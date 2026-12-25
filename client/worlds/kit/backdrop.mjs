import * as THREE from 'three';
import { KIT_PALETTE as P, facetMesh, seededRandom, shadeColor, valueNoise } from './facetKit.mjs';
import { createBatch, tree } from './kitPieces.mjs';
import { outerTerrain } from './kitTerrain.mjs';
import { cloudBank, mountainRange } from './horizon.mjs';

// The land a fortress stands in, for the arenas that stood in a void: the fortress on a plateau of rock, a valley of
// fields and woods below it rising to hills, a ring of far mountains, and a sky over it (its zenith, its horizon, what
// lies below), so that from anywhere on the walls the eye meets country, not black. Presentation only: none of it
// collides, and none of it is drawn where a knight could think it ground (the plateau's top is under the arena's own
// floors and walls; the valley is many metres down, past the abyss).

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };

export const BACKDROP_MOODS = Object.freeze({
  // a green march at dusk: fields and copses, a warm horizon
  dusk: Object.freeze({
    grass: [0x56693a, 0x6c7a40, 0x4a5a33], earth: 0x7a6247, rock: [0x6d655a, 0x5a544b], far: 0x6f7480, snow: 0xd9dade,
    trees: Object.freeze(['oak', 'oak', 'pine']), treeCount: 150, rocks: 40, farms: true, clouds: { cover: 24 },
  }),
  // an iron country: slag and ash, bare stone, dark pines, the glow of other furnaces on the horizon
  forge: Object.freeze({
    grass: [0x4a4436, 0x3d3a32, 0x55503f], earth: 0x3b332c, rock: [0x4c4540, 0x3a3532], far: 0x5a4a44,
    trees: Object.freeze(['pine', 'pine', 'dead']), treeCount: 90, rocks: 70, farms: false, chimneys: true, clouds: { cover: 30, warm: 0.12, dark: 0.62 },
  }),
  // a high pass in winter: snow over everything, black pines, bare rock where it is too steep to lie
  winter: Object.freeze({
    grass: [0xc3ced9, 0xd2dce5, 0xb0bdcb], earth: 0x8d8b88, rock: [0x737a84, 0x5e6570], far: 0x8492a4, snow: 0xe2eaf1, snowline: 0.24,
    trees: Object.freeze(['pine', 'pine', 'pine', 'dead']), treeCount: 190, rocks: 60, farms: false, clouds: { cover: 34, warm: 0.2 },
  }),
});

const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )', '#if 0');

/**
 * What far country is drawn in: matte, lit by the sun and sky alone. In the arena's own materials every pixel of every
 * hill worked out a sheen no one could see, and asked after each of the arena's torches, hundreds of metres off.
 */
function distant(material) {
  const far = new THREE.MeshLambertMaterial({ color: material.color, vertexColors: material.vertexColors, side: material.side });
  far.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', LIGHTS); };
  far.customProgramCacheKey = () => 'distant';
  return far;
}

/** The sky: a dome shaded from what lies below, through the horizon, to the zenith (no fog, drawn behind all). */
export function skyDome({ zenith, horizon, below }, radius) {
  const geometry = new THREE.SphereGeometry(radius, 32, 16);
  const colors = [];
  const [cz, ch, cb] = [new THREE.Color(zenith), new THREE.Color(horizon), new THREE.Color(below)];
  const c = new THREE.Color();
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const h = position.getY(i) / radius;
    if (h >= 0) c.copy(ch).lerp(cz, Math.pow(Math.min(1, h * 1.6), 0.7));
    else c.copy(ch).lerp(cb, Math.min(1, -h * 4));
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'backdrop-sky';
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  // (the sky goes with whoever looks: hung about the arena's middle, its far side fell past the view distance from the
  // arena's ends, and a pale hole opened in the horizon)
  mesh.onBeforeRender = (_renderer, _scene, camera) => mesh.matrixWorld.setPosition(camera.matrixWorld.elements[12], camera.matrixWorld.elements[13], camera.matrixWorld.elements[14]);
  return mesh;
}

/** A dead tree: a bare trunk that leans a little, and forks, each limb growing out of the last. */
export function deadTree(batch, rand, { x, y, z, scale = 1 }) {
  const color = shadeColor(0x4a3c30, 0.8 + rand() * 0.3), sides = 5;
  const limb = (from, to, r0, r1) => {
    const d = [0, 1, 2].map((i) => to[i] - from[i]), l = Math.hypot(...d) || 1, [dx, dy, dz] = d.map((v) => v / l);
    const flat = Math.hypot(dx, dz) || 1, u = flat < 0.05 ? [1, 0, 0] : [dz / flat, 0, -dx / flat], v = [dy * u[2] - dz * u[1], dz * u[0] - dx * u[2], dx * u[1] - dy * u[0]];
    const ring = (c, r) => Array.from({ length: sides }, (_, i) => { const a = i / sides * Math.PI * 2, [p, q] = [Math.cos(a) * r, Math.sin(a) * r]; return [0, 1, 2].map((k) => c[k] + u[k] * p + v[k] * q); });
    const [a, b] = [ring(from, r0), ring(to, r1)];
    for (let i = 0; i < sides; i += 1) { const j = (i + 1) % sides, tone = color.clone().multiplyScalar(0.88 + rand() * 0.24); batch.wood.tri(a[i], a[j], b[j], tone); batch.wood.tri(a[i], b[j], b[i], tone); }
  };
  const lean = [(rand() - 0.5) * 0.5 * scale, (rand() - 0.5) * 0.5 * scale], fork = [x + lean[0], y + 1.9 * scale, z + lean[1]], head = [x + lean[0] * 1.3, y + 3.5 * scale, z + lean[1] * 1.9];
  limb([x, y - 0.15, z], fork, 0.24 * scale, 0.16 * scale); limb(fork, head, 0.16 * scale, 0.04 * scale);
  const turn = rand() * 6.3;
  for (let i = 0; i < 4; i += 1) {
    const a = turn + i * 2.2 + rand() * 0.5, up = 0.1 + i * 0.22, from = [0, 1, 2].map((k) => fork[k] + (head[k] - fork[k]) * up), long = (1.5 - i * 0.22) * scale;
    const elbow = [from[0] + Math.cos(a) * long * 0.6, from[1] + long * 0.35, from[2] + Math.sin(a) * long * 0.6], tip = [elbow[0] + Math.cos(a + 0.4) * long * 0.4, elbow[1] + long * 0.6, elbow[2] + Math.sin(a + 0.4) * long * 0.4];
    limb(from, elbow, 0.1 * scale, 0.06 * scale); limb(elbow, tip, 0.06 * scale, 0.02 * scale);
    if (i < 3) limb(elbow, [elbow[0] + Math.cos(a - 0.8) * long * 0.45, elbow[1] + long * 0.2, elbow[2] + Math.sin(a - 0.8) * long * 0.45], 0.045 * scale, 0.015 * scale);
  }
}

/**
 * Build the land round a fortress. footprint: [minX, maxX, minZ, maxZ] of everything playable (its walls included);
 * floorY: the arena's ground level. Returns the meshes added (for disposal) and the sky.
 */
export function buildBackdrop(group, {
  footprint, floorY = 0, sky, sun = [20, 30, -20], mood = BACKDROP_MOODS.dusk, seed = 1, radius = 330, depth = 18, materials, hills: hillScale = 1,
}) {
  const rand = seededRandom(seed);
  const batch = createBatch();
  const [minX, maxX, minZ, maxZ] = footprint;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const top = floorY - 0.32;
  const valleyY = floorY - depth;
  // how far (x, z) lies outside the footprint (0 within it)
  const outside = (x, z) => Math.hypot(Math.max(0, minX - x, x - maxX), Math.max(0, minZ - z, z - maxZ));
  const skirt = 10; // the cliff's foot spreads this far out
  const heightAt = (x, z) => {
    const d = outside(x, z);
    const roll = (valueNoise(x * 0.025, z * 0.025, seed) - 0.5) * 7 + (valueNoise(x * 0.08, z * 0.08, seed + 3) - 0.5) * 2;
    // (hillScale: how high the land rises toward the horizon; a near hill can loom over a long arena's end)
    const hills = smooth((d - 60) / 170) * (26 + valueNoise(x * 0.012, z * 0.012, seed + 7) * 34) * hillScale;
    return valleyY + roll * smooth((d - skirt) / 25) + hills;
  };
  const [grassA, grassB, grassC] = mood.grass;
  const colorAt = (x, y, z) => {
    const n = valueNoise(x * 0.04, z * 0.04, seed + 11);
    // fields: long strips in patches (a farmed march), else the land's own patchwork
    const field = mood.farms ? Math.floor(valueNoise(x * 0.012, z * 0.02, seed + 13) * 6) : -1;
    let color = n < 0.33 ? grassA : n < 0.66 ? grassB : grassC;
    if (field === 2) color = shadeColor(0xa08c55, 0.9 + valueNoise(x * 0.3, 0, seed) * 0.15);
    else if (field === 4) color = shadeColor(mood.earth, 1.05);
    const rise = (y - valleyY) / 40;
    if (rise > 0.6) color = shadeColor(mood.rock[0], 0.95 + n * 0.15);
    return shadeColor(color, 0.92 + valueNoise(x * 0.5, z * 0.5, seed + 17) * 0.16);
  };

  // the plateau: rock walls from just under the arena's edge down to the valley, splayed and broken
  const corners = [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]];
  for (let side = 0; side < 4; side += 1) {
    const [ax, az] = corners[side];
    const [bx, bz] = corners[(side + 1) % 4];
    const length = Math.hypot(bx - ax, bz - az);
    const segments = Math.max(2, Math.round(length / 3));
    const out = [(bz - az) / length, -(bx - ax) / length]; // outward, for a counter-clockwise ring seen from above
    const ring = [];
    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const [x, z] = [lerp(ax, bx, t), lerp(az, bz, t)];
      const spread = skirt * (0.55 + rand() * 0.45);
      const mid = 0.4 + rand() * 0.25;
      const shelf = spread * (0.25 + rand() * 0.2);
      ring.push([
        [x, top, z],
        [x + out[0] * shelf, lerp(top, valleyY, mid), z + out[1] * shelf],
        [x + out[0] * spread, heightAt(x + out[0] * spread, z + out[1] * spread) - 0.5, z + out[1] * spread],
      ]);
    }
    for (let i = 0; i < segments; i += 1) {
      for (let k = 0; k < 2; k += 1) {
        const tone = shadeColor(mood.rock[k], 0.85 + rand() * 0.3);
        batch.stone.quad(ring[i][k], ring[i + 1][k], ring[i + 1][k + 1], ring[i][k + 1], tone);
      }
    }
  }
  // the plateau's hollow under the arena, floored with rock at the valley's level: a pit in the arena (past its abyss)
  // looks down onto rock far below, not into the sky's underside
  batch.stone.quad([minX, valleyY, minZ], [minX, valleyY, maxZ], [maxX, valleyY, maxZ], [maxX, valleyY, minZ], shadeColor(mood.rock[1], 0.7));
  // the valley and its hills, round the plateau
  outerTerrain(batch, {
    minX: cx - radius, maxX: cx + radius, minZ: cz - radius, maxZ: cz + radius, cell: 7,
    heightAt, colorAt: (x, y, z) => colorAt(x, y, z),
    exclude: (x, z) => outside(x, z) < skirt * 0.6 || Math.hypot(x - cx, z - cz) > radius,
  });
  // woods and copses: trees in clumps out in the valley
  const kinds = mood.trees;
  for (let n = 0; n < mood.treeCount; n += 1) {
    const a = rand() * Math.PI * 2;
    const r = lerp(Math.max(maxX - minX, maxZ - minZ) * 0.5 + 25, radius * 0.75, Math.pow(rand(), 0.8));
    const clump = 1 + Math.floor(rand() * 4);
    for (let k = 0; k < clump; k += 1) {
      const x = cx + Math.cos(a) * r + (rand() - 0.5) * 9;
      const z = cz + Math.sin(a) * r + (rand() - 0.5) * 9;
      if (outside(x, z) < skirt + 6) continue;
      const kind = kinds[Math.floor(rand() * kinds.length)];
      const scale = 1.6 + rand() * 1.4;
      if (kind === 'dead') deadTree(batch, rand, { x, y: heightAt(x, z), z, scale });
      else tree(batch, rand, { x, y: heightAt(x, z), z, scale, kind });
    }
  }
  // boulders strewn below the cliffs and over the hills
  for (let n = 0; n < mood.rocks; n += 1) {
    const a = rand() * Math.PI * 2;
    const r = lerp(Math.max(maxX - minX, maxZ - minZ) * 0.5 + 12, radius * 0.6, rand());
    const [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
    if (outside(x, z) < skirt) continue;
    const s = 0.8 + rand() * 2.6;
    batch.stone.lump({ cx: x, cy: heightAt(x, z) + s * 0.35, cz: z, rx: s, ry: s * 0.7, rz: s * (0.8 + rand() * 0.4), color: shadeColor(mood.rock[n % 2], 0.85 + rand() * 0.3), rand, squash: 0.2 });
  }
  // the far mountains: a ridge folded all the way round, paled by distance, the highest of it in snow
  mountainRange({
    cx, cz, radius: radius * 0.9, thickness: radius * 0.32, foot: valleyY - 12, height: 150 + 26 * hillScale + depth, seed: seed + 29,
    emit: ([p, q, w], share, grain) => {
      const snowy = mood.snow && share > (mood.snowline ?? 0.56) + grain * 0.12;
      batch.stone.tri(p, q, w, shadeColor(snowy ? mood.snow : mood.far, 0.86 + grain * 0.2 + share * 0.15));
    },
  });
  // other forges on the horizon: chimneys with a glow at their tops (the forge country only)
  const glows = [];
  if (mood.chimneys) {
    for (let n = 0; n < 7; n += 1) {
      const a = rand() * Math.PI * 2;
      const r = radius * (0.45 + rand() * 0.3);
      const [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
      const y = heightAt(x, z);
      const h = 18 + rand() * 16;
      batch.stone.prism({ cx: x, cy: y, cz: z, radiusBottom: 2.6, radiusTop: 1.7, height: h, sides: 6, color: shadeColor(0x3a3230, 0.9 + rand() * 0.2), rand });
      batch.stone.block({ cx: x + 4, cy: y, cz: z + 1, sx: 9, sy: 6, sz: 7, chamfer: 0.1, jitter: 0.1, color: shadeColor(0x3d3532, 1), rand });
      glows.push([x, y + h + 0.6, z]);
    }
  }

  const added = [];
  const own = materials;
  for (const [name, builder] of Object.entries(batch)) {
    if (!builder.triangleCount) continue;
    const mesh = facetMesh(builder, distant(own[name]), { castShadow: false, receiveShadow: false, name: `backdrop-${name}` });
    // (each world puts away its own meshes' geometry and its kit's materials; this one goes with its geometry)
    mesh.geometry.addEventListener('dispose', () => mesh.material.dispose());
    group.add(mesh);
    added.push(mesh);
  }
  const dome = skyDome(sky, radius * 1.35);
  group.add(dome);
  added.push(dome);
  // (the clouds go with whoever looks, as the sky does, and take whatever tint a world puts over its sky as the day goes)
  const clouds = cloudBank({ sky, sun, radius: radius * 1.35, seed: seed + 5, ...mood.clouds });
  clouds.onBeforeRender = (_renderer, _scene, camera) => {
    clouds.matrixWorld.setPosition(camera.matrixWorld.elements[12], camera.matrixWorld.elements[13], camera.matrixWorld.elements[14]);
    clouds.material.color.copy(dome.material.color);
  };
  clouds.geometry.addEventListener('dispose', () => clouds.material.dispose());
  group.add(clouds);
  added.push(clouds);
  return { meshes: added, sky: dome, glows, heightAt };
}

/** The view distance and fog an arena with a backdrop wants: far enough to see its hills, the fog its horizon's. */
export function backdropLighting(lighting, { radius = 330, density = 0.0026 } = {}) {
  // (the haze is the horizon's colour drawn halfway to the zenith's and greyed: the horizon's own, at full strength,
  // washed the whole arena orange)
  const haze = new THREE.Color(lighting.sky?.horizon ?? lighting.fog.color)
    .lerp(new THREE.Color(lighting.sky?.zenith ?? lighting.fog.color), 0.45);
  const grey = (haze.r + haze.g + haze.b) / 3;
  haze.lerp(new THREE.Color(grey, grey, grey), 0.35);
  return Object.freeze({
    ...lighting,
    cameraFar: radius * 1.6,
    background: haze.getHex(),
    fog: Object.freeze({ color: haze.getHex(), density }),
  });
}

export { P as BACKDROP_PALETTE };
