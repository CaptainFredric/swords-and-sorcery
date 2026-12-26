// A battlefield small enough to stand on a table: the Chronicles' own models of the maps (chronicleStand.mjs). Each is
// made from the same floors, ramps, walls and trees the real one is fought on (shared/worlds), so it is always the map as
// it is. Pure but for three.js: buildPlaceModel(id) gives a group in the map's own metres; whoever shows it sizes it.
import * as THREE from 'three';
import { getWorld } from '../../shared/worlds/registry.mjs';
import { edgeCountry } from '../../shared/worlds/edgeCountries.mjs';
import { FacetBuilder, KIT_PALETTE as P, seededRandom, shadeColor } from '../worlds/kit/facetKit.mjs';

const LOOKS = Object.freeze({
  stone: P.stone, limestone: P.stoneLight, marble: 0xd8cfb9, paving: P.paving, plaster: P.plaster, timber: 0x7a5a40, wood: 0x7a5a40, cloth: P.crimson,
  straw: 0xc9a860, thatch: P.thatch, slate: P.slate, earth: P.earth, dirt: P.earth, grass: P.grass, iron: 0x55585c, brass: P.brass, foliage: P.foliage, hedge: P.hedge, arcane: P.rune,
});
// how each is told apart from this far off: high (a wide country's walls stand taller than they are, or they would not
// be seen), its ground if it is not the usual, round (a country is cut to a disc, where there is something to see), and
// the part of it shown when the whole would be a ribbon;
// faces, the side it is best seen from
const PLACES = Object.freeze({
  'standing-ground': { high: 2.6, round: 116 },
  'cold-shoulder': { high: 2.6, snow: true, round: 106 },
  'high-grounds': { high: 1 },
  'restless-day': { high: 1.35 },
  outerworks: { high: 1.35 },
  'ruined-keep': { high: 1.2, faces: 0.6 + Math.PI },
  castleward: { high: 1.15 },
  'greener-pastures': { high: 2, x: [-40, 92], z: [-742, -598] },
});
// (floors are set a tone under the walls that stand on them)
const UNDERFOOT = Object.freeze({ ...LOOKS, stone: 0x6f6452, limestone: 0x8d8068, paving: 0x857a66, marble: 0xc9bda4, timber: 0x6b4d37 });
const SNOW = 0xc9d3de, SNOW_ROAD = 0x9d978f;
// (too small to be seen from here, or in the way of seeing: a ceiling is under its roof)
const UNSEEN = new Set(['ceiling', 'furnishing', 'waystone', 'ramp-footing', 'stair-footing', 'footing', 'bridge-footing']);

const box = (b, [x, y, z], [sx, sy, sz], color, rand, chamfer = 0) => b.block({ cx: x, cy: y - sy / 2, cz: z, sx, sy, sz, chamfer, jitter: 0, color, rand, shade: 0.1, bottom: true });

function tree(b, s, rand, high, snow, wide) {
  const [x, y, z] = s.center, foot = (y - s.size[1] / 2) * high, tall = s.size[1] * high, pine = s.tree === 'pine' || snow;
  b.prism({ cx: x, cy: foot, cz: z, radiusBottom: wide * 0.2, radiusTop: wide * 0.14, height: tall * 0.7, sides: 5, color: P.timber, rand });
  if (pine) for (const [up, r] of [[0.35, 1], [0.8, 0.72], [1.2, 0.45]]) b.prism({ cx: x, cy: foot + tall * up, cz: z, radiusBottom: wide * r, radiusTop: 0.02, height: tall * 0.65, sides: 6, color: snow && up > 1 ? SNOW : 0x3f5b41, rand });
  else b.lump({ cx: x, cy: foot + tall * 1.05, cz: z, rx: wide * 1.15, ry: wide * 0.95, rz: wide * 1.15, color: rand() < 0.5 ? P.foliage : P.foliageLight, rand });
}

export function buildPlaceModel(id) {
  const world = getWorld(id), country = edgeCountry(id), look = PLACES[id] ?? {}, high = look.high ?? 1.2, rand = seededRandom(77);
  const land = new FacetBuilder(), metal = new FacetBuilder();
  const inside = (x, z) => (look.round ? Math.hypot(x, z) < look.round - 1.5 : !look.x || (x >= look.x[0] && x <= look.x[1] && z >= look.z[0] && z <= look.z[1]));
  const cut = ({ center, size }) => {
    if (!look.x) return { center, size };
    const [a, b, c, d] = [Math.max(look.x[0], center[0] - size[0] / 2), Math.min(look.x[1], center[0] + size[0] / 2), Math.max(look.z[0], center[2] - size[2] / 2), Math.min(look.z[1], center[2] + size[2] / 2)];
    return b - a > 0.05 && d - c > 0.05 ? { center: [(a + b) / 2, center[1], (c + d) / 2], size: [b - a, size[1], d - c] } : null;
  };
  const min = [Infinity, Infinity], max = [-Infinity, -Infinity];
  const ground = Math.min(...world.floors.filter((f) => cut(f)).map((f) => f.y ?? 0));
  const deep = (world.abyssY ?? -9) < -20; // (hung over nothing: its floors are as thick as they are, with air under them)
  for (const f of world.floors) {
    const part = cut(f);
    if (!part) continue;
    const { center: [x, , z], size: [sx, , sz] } = part, top = (f.y ?? 0) * high, under = deep ? top - 1.4 : (ground - 0.9) * high;
    const color = look.snow && f.material !== 'stone' ? SNOW : UNDERFOOT[f.material] ?? P.stone;
    // (level floors side by side share their edges: a hair between their heights keeps one from flickering through another)
    const thick = top - under - rand() * 0.02 * high;
    if (look.round && sx > look.round) {
      land.prism({ cx: x, cy: under, cz: z, radiusBottom: look.round, radiusTop: look.round, height: thick, sides: 40, color, rand, shade: 0.03 });
      min[0] = min[1] = -look.round; max[0] = max[1] = look.round;
      continue;
    }
    box(land, [x, under + thick / 2, z], [sx, thick, sz], shadeColor(color, 0.94 + rand() * 0.1).getHex(), rand);
    min[0] = Math.min(min[0], x - sx / 2); max[0] = Math.max(max[0], x + sx / 2);
    min[1] = Math.min(min[1], z - sz / 2); max[1] = Math.max(max[1], z + sz / 2);
  }
  const across = Math.max(max[0] - min[0], max[1] - min[1]), least = across / 230;
  for (const r of world.ramps ?? []) {
    if (!inside((r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2)) continue;
    const { minX: a, maxX: b, minZ: c, maxZ: d } = r, y = (x, z) => high * (r.startY + (r.endY - r.startY) * (r.axis === 'x' ? (x - a) / (b - a) : (z - c) / (d - c)));
    const color = r.material ? LOOKS[r.material] ?? P.stoneDark : r.steps || !country ? P.stoneDark : look.snow ? SNOW : P.grassLight, corners = [[a, d], [b, d], [b, c], [a, c]];
    const top = corners.map(([x, z]) => [x, y(x, z) + 0.05, z]), foot = deep ? (p) => [p[0], p[1] - 1.4, p[2]] : (p) => [p[0], Math.min(r.startY, r.endY) * high - 0.05, p[2]];
    land.quad(...top, color);
    for (let i = 0; i < 4; i += 1) { const k = (i + 1) % 4; land.quad(foot(top[i]), foot(top[k]), top[k], top[i], shadeColor(color, 0.82).getHex()); }
    if (deep) land.quad(...[...top].reverse().map(foot), shadeColor(color, 0.7).getHex());
  }
  // a country's roads and its frozen water, laid on it
  for (const points of country?.roads ?? []) for (let i = 1; i < points.length; i += 1) {
    if (!inside(...points[i])) continue;
    let [[x0, z0], [x1, z1]] = [points[i - 1], points[i]];
    const far = Math.hypot(x0, z0);
    if (look.round && far > look.round) { x0 *= look.round / far; z0 *= look.round / far; }
    const long = Math.hypot(x1 - x0, z1 - z0) || 1, [nx, nz] = [(z1 - z0) / long * 2.6, -(x1 - x0) / long * 2.6], y = 0.14 * high;
    land.quad([x1 - nx, y, z1 - nz], [x1 + nx, y, z1 + nz], [x0 + nx, y, z0 + nz], [x0 - nx, y, z0 - nz], look.snow ? SNOW_ROAD : 0xa98e64);
  }
  if (country?.mere) metal.prism({ cx: country.mere.x, cy: 0, cz: country.mere.z, radiusBottom: country.mere.radius, radiusTop: country.mere.radius, height: 0.25 * high, sides: 18, color: 0x8fc4dc, rand, shade: 0.04 });
  const housed = new Set((country?.dwellings ?? []).map((d) => d.id));
  for (const s of world.solids) {
    if (UNSEEN.has(s.kind) || !inside(s.center[0], s.center[2])) continue;
    if (s.kind === 'tree') { tree(land, s, rand, high, look.snow, across / 75); continue; }
    if (s.kind === 'hedge' || s.kind === 'boulder') { const [x, y, z] = s.center, [sx, sy, sz] = s.size; if (s.kind === 'boulder') { land.lump({ cx: x, cy: y * high, cz: z, rx: sx / 2, ry: sy / 2 * high, rz: sz / 2, color: P.stoneDark, rand }); continue; } box(land, [x, y * high, z], [sx, sy * high, sz], P.hedge, rand); continue; }
    // (nothing thinner than can be seen)
    const { center: [px, , pz], size: [sx, sy, sz] } = cut(s) ?? s, size = [Math.max(least, sx), Math.max(least, sy * high), Math.max(least, sz)], into = s.material === 'iron' || s.material === 'brass' ? metal : land;
    box(into, [px, s.center[1] * high, pz], size, LOOKS[s.material] ?? P.stone, rand, Math.min(0.12, least));
    if (look.snow && size[0] * size[2] > 1.5 && !housed.has(s.kind)) land.quad(...[[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) => [s.center[0] + u * size[0] / 2, s.center[1] * high + size[1] / 2 + 0.06, s.center[2] + v * size[2] / 2]), SNOW);
  }
  for (const d of country?.dwellings ?? []) {
    const color = look.snow ? SNOW : d.roof === 'thatch' ? P.thatch : 0x7a4a3a, turned = d.sz > d.sx;
    land.roof({ cx: d.x, cy: (d.walls ?? 3) * high, cz: d.z, sx: turned ? d.sz : d.sx, sz: turned ? d.sx : d.sz, height: Math.min(d.sx, d.sz) * 0.42 * Math.min(high, 1.5), overhang: 0.6, ridge: Math.max(d.sx, d.sz) / 2, color, rand, rotY: turned ? Math.PI / 2 : 0 });
  }
  for (const t of world.trees ?? []) grown(land, t, rand);
  // where it is fought over: a brass ring round each
  for (const o of world.objectives ?? []) {
    const at = o.center ?? o.position ?? o, [ox, oy, oz] = Array.isArray(at) ? at : [at.x, at.y ?? 0, at.z], far = Math.max(o.radius ?? 5, 3), wide = across * 0.007, y = oy * high + 0.12 * high + across * 0.002;
    for (let i = 0; i < 28; i += 1) {
      const [a, c] = [i / 28 * Math.PI * 2, (i + 1) / 28 * Math.PI * 2], on = (t, d) => [ox + Math.cos(t) * d, y, oz + Math.sin(t) * d];
      metal.quad(on(a, far - wide), on(c, far - wide), on(c, far + wide), on(a, far + wide), 0xf0c050);
    }
  }

  const group = new THREE.Group();
  group.name = `place-${id}`;
  for (const [b, metalness, roughness] of [[land, 0.02, 0.9], [metal, 0.35, 0.4]]) {
    if (!b.triangleCount) continue;
    const mesh = new THREE.Mesh(b.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness, roughness }));
    mesh.castShadow = true;
    group.add(mesh);
  }
  // the board it stands on
  if (!deep) {
    const board = new FacetBuilder(), [w, l] = [max[0] - min[0], max[1] - min[1]], [x, z] = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2], y = (ground - 0.9) * high, edge = across * 0.022;
    if (look.round) board.prism({ cx: x, cy: y - edge * 1.4, cz: z, radiusBottom: look.round + edge * 1.5, radiusTop: look.round + edge, height: edge * 1.4 + 0.02, sides: 40, color: 0x4e3524, rand, shade: 0.03 });
    else board.block({ cx: x, cy: y - edge * 1.4, cz: z, sx: w + edge * 2, sy: edge * 1.4 + 0.02, sz: l + edge * 2, chamfer: edge * 0.3, jitter: 0, color: 0x4e3524, rand, shade: 0.06, bottom: true });
    const mesh = new THREE.Mesh(board.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05 }));
    mesh.castShadow = true;
    group.add(mesh);
  }
  return { group, faces: look.faces ?? 0.6, dispose: () => group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }) };
}

// (the High Grounds' own: as tall as towers, and what everything there is hung from)
const BLOOMS = Object.freeze({ rose: 0xd98fa3, gold: 0xe2b85c, ivory: 0xe9dfc4 });
function grown(b, { x, z, radius: r, height, bloom }, rand) {
  b.prism({ cx: x, cy: -14, cz: z, radiusBottom: r * 1.25, radiusTop: r * 0.6, height: height + 8, sides: 8, color: 0x6d5140, rand });
  for (let i = 0; i < 10; i += 1) {
    const a = i * 2.4, top = i > 5, out = r * (top ? 1 : 1.9);
    b.lump({ cx: x + Math.cos(a) * out, cy: height - 6 + (top ? r * 0.9 : (i % 2) * r * 0.3), cz: z + Math.sin(a) * out, rx: r * 1.5, ry: r * 0.8, rz: r * 1.5, color: top ? BLOOMS[bloom] : P.foliage, rand });
  }
}
