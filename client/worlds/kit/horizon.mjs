import * as THREE from 'three';
import { seededRandom, valueNoise } from './facetKit.mjs';

// What stands at the edge of sight: the mountains, and the clouds over them. A sky that was only a gradient left the top
// half of every view empty, and the far peaks were cones, which read as pyramids. The ranges here are one ridge folded
// all the way round (crests, saddles, spurs running down to the foot); the clouds are flat-bottomed banks in the same
// cut facets as everything else, lit from the world's own sun and paled into its own horizon. Presentation only.

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const ridged = (n) => 1 - Math.abs(2 * n - 1);

/**
 * A mountain range right round (cx, cz): emit(triangle, share, grain) for each facet, its corners as [x, y, z], `share`
 * how far up the mountain it stands (0 the foot, 1 the highest crest) and `grain` a number of its own to vary it by.
 * It has no back: nobody goes there.
 */
export function mountainRange({ cx = 0, cz = 0, radius, thickness = radius * 0.28, foot, height, seed = 1, segments = 200, rows = 6, emit }) {
  const around = (a, k, s) => valueNoise(Math.cos(a) * k + 40, Math.sin(a) * k + 40, seed + s);
  const crest = (a) => {
    // where the high ground is, then its summits, then the teeth along them
    const mass = 0.16 + 0.95 * around(a, 1.9, 1) ** 1.3;
    return mass * (0.34 + 0.62 * ridged(around(a, 3.6, 2)) ** 1.6 + 0.14 * ridged(around(a, 9, 3)) + 0.07 * around(a, 31, 4));
  };
  const point = (i, r) => {
    const t = r / rows, a = ((i + (r % 2 ? 0.5 : 0)) / segments) * TAU, h = crest(a);
    // spurs and gullies, deepest halfway up: the flank's own ridges run down out of the crest's
    const fold = (ridged(around(a, 11, 5)) - 0.5) * 4 * t * (1 - t);
    const lift = Math.pow(t, 1.25) * (1 + fold * 0.42), out = radius + thickness * t - fold * thickness * 0.3;
    return [cx + Math.cos(a) * out, foot + height * h * lift, cz + Math.sin(a) * out];
  };
  const grid = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: segments }, (_, i) => point(i, r)));
  const face = (a, b, c, k) => emit([a, b, c], (((a[1] + b[1] + c[1]) / 3) - foot) / height, ((k * 7919) % 101) / 100);
  for (let r = 0; r < rows; r += 1) for (let i = 0; i < segments; i += 1) {
    const j = (i + 1) % segments, low = grid[r], up = grid[r + 1], k = r * segments + i;
    // (odd rows stand half a step round, so no two rows' edges line up into a rib); wound to face the middle
    if (r % 2 === 0) { face(low[i], low[j], up[i], k); face(low[j], up[j], up[i], k + 3); }
    else { face(low[i], up[j], up[i], k); face(low[i], low[j], up[j], k + 3); }
  }
}

function facetsMesh(positions, colors, name) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
  mesh.name = name;
  mesh.frustumCulled = false;
  return mesh;
}

const normal = new THREE.Vector3(), edge = new THREE.Vector3(), corner = new THREE.Vector3();
function facing([a, b, c], toward) {
  corner.set(...a);
  normal.set(...b).sub(corner).cross(edge.set(...c).sub(corner)).normalize();
  return normal.dot(toward);
}

/**
 * The mountains painted onto a sky that goes with the viewer (for a world whose own country ends close by): unlit, their
 * light worked out here from its sun, paled toward its horizon.
 */
export function paintedRange({ sky, sun, radius, color = 0x6f7480, snow = 0xe8e6e4, height = radius * 0.24, haze = 0.5, seed = 1 }) {
  const toSun = new THREE.Vector3(...sun).normalize();
  const horizon = new THREE.Color(sky.horizon), rock = new THREE.Color(color), white = new THREE.Color(snow), c = new THREE.Color();
  const positions = [], colors = [];
  mountainRange({ radius: radius * 0.84, thickness: radius * 0.1, foot: -radius * 0.05, height, seed, emit: (triangle, share, grain) => {
    const lit = Math.max(0, facing(triangle, toSun));
    c.copy(rock);
    if (share > 0.52 + grain * 0.12) c.lerp(white, 0.75);
    c.multiplyScalar(0.66 + lit * 0.62 + grain * 0.06).lerp(horizon, clamp01(haze + (0.35 - share) * 0.5));
    for (const p of triangle) { positions.push(...p); colors.push(c.r, c.g, c.b); }
  } });
  const mesh = facetsMesh(positions, colors, 'horizon-range');
  mesh.renderOrder = -8;
  return mesh;
}

/**
 * Clouds round the sky, inside a dome of `radius`: banks low over the horizon, looser ones higher up. `cover` is how
 * many. Coloured once from the sky's own zenith and horizon, so a dusk's clouds are a dusk's.
 */
export function cloudBank({ sky, sun, radius, cover = 22, seed = 1, warm = 0.55, dark = 0.8 }) {
  const rand = seededRandom(seed * 131 + 7), toSun = new THREE.Vector3(...sun).normalize();
  const zenith = new THREE.Color(sky.zenith), horizon = new THREE.Color(sky.horizon);
  const top = horizon.clone().lerp(new THREE.Color(0xffffff), warm), under = zenith.clone().lerp(horizon, 0.35).multiplyScalar(dark), c = new THREE.Color();
  const ball = new THREE.IcosahedronGeometry(1, 1).getAttribute('position');
  const positions = [], colors = [], p = new THREE.Vector3();
  for (let n = 0; n < cover; n += 1) {
    // (spread round evenly and then disturbed: left to chance they crowd one side of the sky)
    const low = n % 3 !== 2, at = ((n * 0.618) % 1) * TAU + (rand() - 0.5) * 0.35;
    const rise = low ? 0.13 + rand() * 0.15 : 0.34 + rand() * 0.3, wide = radius * (low ? 0.13 + rand() * 0.13 : 0.09 + rand() * 0.09) * (n % 5 === 0 ? 1.7 : 1), tall = wide * (low ? 0.2 : 0.3);
    const out = radius * 0.94, [ca, sa, cr, sr] = [Math.cos(at), Math.sin(at), Math.cos(rise), Math.sin(rise)];
    const centre = new THREE.Vector3(ca * cr, sr, sa * cr).multiplyScalar(out), right = new THREE.Vector3(-sa, 0, ca), deep = new THREE.Vector3(ca, 0, sa);
    const puffs = 6 + Math.floor(rand() * 4);
    for (let k = 0; k < puffs; k += 1) {
      const u = (k + 0.5) / puffs * 2 - 1, swell = 1 - u * u * 0.75;
      const rx = wide * (0.22 + rand() * 0.14), ry = tall * (0.55 + rand() * 0.6) * swell, rz = wide * 0.16;
      const ox = u * wide * 0.85, oy = ry * 0.25, oz = (rand() - 0.5) * wide * 0.16;
      for (let f = 0; f < ball.count; f += 3) {
        const triangle = [0, 1, 2].map((v) => {
          p.fromBufferAttribute(ball, f + v);
          // the flat underside a cloud has
          const y = Math.max(p.y * ry + oy, -tall * 0.12), x = p.x * rx + ox, z = p.z * rz + oz;
          const at = [centre.x + right.x * x + deep.x * z, centre.y + y, centre.z + right.z * x + deep.z * z];
          // (a wide bank's ends bend round with the sky: straight, they went out through it)
          const inside = Math.min(1, (radius * 0.98) / Math.hypot(...at));
          return at.map((n) => n * inside);
        });
        const level = clamp01(((triangle[0][1] + triangle[1][1] + triangle[2][1]) / 3 - centre.y) / tall + 0.1);
        const lit = clamp01(facing(triangle, toSun) * 0.5 + 0.35 + level * 0.35);
        c.copy(under).lerp(top, lit).lerp(horizon, clamp01(0.62 - rise * 1.5));
        for (const q of triangle) { positions.push(...q); colors.push(c.r, c.g, c.b); }
      }
    }
  }
  const mesh = facetsMesh(positions, colors, 'horizon-clouds');
  mesh.renderOrder = -9;
  return mesh;
}
