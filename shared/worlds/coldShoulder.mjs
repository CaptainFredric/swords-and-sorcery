import { WALL, box, doorOffset, dwellingsFrom, layoutKit } from './countryKit.mjs';

// The Cold Shoulder: a high pass in winter, and Edge of Victory's second country. An army stopped here for one night,
// some years ago, and its engines are still here. Ten roads, ten knights. North is -z, east is +x, as on the map.
//
//   the Mere               frozen over, in the middle of everything: open ice, and a few slabs of it stood on end
//   the Long Way Round     (east) the inn. A knight told there was an inn this way was told the truth
//   the Shrine             (south-east) a paved yard with half its columns
//   the Hamlet             (south) four huts, fires still lit
//   the Old Wall           along the south, mostly fallen over
//   the Engine Park        (south-west) where the army left what it could not pull
//   the Watchtower         (west) on its bank; the Winter Quarters (north), tents and all; pines wherever pines can stand
//
// The rules, the houses and everything else are as in the first country (countryKit.mjs, StandingGroundRenderer).

export const COLD_SHOULDER_HALF = 132;
const RING = 110, ARRIVE = 100, STEP = Math.PI / 5, YARD = 1.2;
export const MERE = Object.freeze({ x: 0, z: 0, radius: 23 });

export const ROADS = Object.freeze(['the High Road', 'the Trappers\u2019 Way', 'the Inn Road', 'the Long Way', 'the Hamlet Lane', 'the Wall Road', 'the Engineers\u2019 Road', 'the Tower Road',
  'the Woodsmoke Path', 'the Quartermasters\u2019 Road'].map((name, i) => Object.freeze({ name, angle: i * STEP, x: Math.sin(i * STEP) * ARRIVE, z: -Math.cos(i * STEP) * ARRIVE })));
export const ROAD_LINES = Object.freeze(ROADS.map((road, i) => {
  const [dx, dz] = [Math.sin(road.angle), -Math.cos(road.angle)], at = (r, off = 0) => [dx * r - dz * off, dz * r + dx * off];
  return Object.freeze({ name: road.name, points: Object.freeze([at(131), at(ARRIVE), at(76, i % 2 ? 1.6 : -1.6), at(52, i % 2 ? -1 : 1), at(33)]) });
}));
export const RING_ROAD = Object.freeze(Array.from({ length: 25 }, (_, i) => [Math.sin(i / 24 * Math.PI * 2) * 32, -Math.cos(i / 24 * Math.PI * 2) * 32]));
export const LANDMARKS = Object.freeze([
  { id: 'mere', name: 'The Mere', x: 0, z: 0 }, { id: 'inn', name: 'The Long Way Round', x: 64, z: 0 }, { id: 'shrine', name: 'The Shrine', x: 54, z: 40 }, { id: 'hamlet', name: 'The Hamlet', x: 20, z: 61 },
  { id: 'park', name: 'The Engine Park', x: -53, z: 40 }, { id: 'tower', name: 'The Watchtower', x: -68, z: 0 }, { id: 'quarters', name: 'The Winter Quarters', x: -20, z: -64 },
].map(Object.freeze));

const { solids, terrace, wayUp, wall, fence, raise, tree, prop, inRoad, next, finish } = layoutKit({ half: COLD_SHOULDER_HALF, lines: [...ROAD_LINES.map((l) => l.points), RING_ROAD] });

export const DWELLINGS = dwellingsFrom([
  ['inn', 'barn', 64, 0, 14, 8.4, ['-z', '+z'], 'slate'], ['stable', 'hut', 83, -2, 6.4, 6, ['+z'], 'thatch'],
  ['hut-0', 'hut', 12.5, 53.5, 6.6, 6, ['+z'], 'thatch'], ['hut-1', 'hut', 28, 54.5, 6.6, 6, ['+z'], 'slate'], ['hut-2', 'hut', 12.5, 69.5, 7.2, 6, ['-z', '+z'], 'slate'], ['hut-3', 'hut', 29, 70, 6.6, 6, ['-z'], 'thatch'],
  ['trappers', 'hut', 53, -41, 7, 6, ['+z', '-z'], 'thatch'], ['woodsmoke', 'hut', -52, -39, 6.6, 6, ['+z'], 'thatch'],
]);

const PICKUP_SPOTS = [...ROADS.map((r, i) => { const a = r.angle + (i % 2 ? 0.08 : -0.08); return { x: +(Math.sin(a) * 82).toFixed(2), y: 0, z: +(-Math.cos(a) * 82).toFixed(2), kind: i % 2 ? 'spell' : 'technique' }; }),
  { x: 0, y: 0, z: 0, kind: 'ultimate' }, { x: 54, y: YARD, z: 40, kind: 'ultimate' }, { x: -70, y: YARD, z: 0, kind: 'ultimate' }, { x: -20, y: 0, z: -66, kind: 'ultimate' }, { x: -20, y: 0, z: 87, kind: 'ultimate' },
  { x: 20, y: 0, z: 61.5, kind: 'spell' }, { x: -54, y: 0, z: 46, kind: 'technique' }, { x: 24, y: 0, z: -58, kind: 'spell' }, { x: -30, y: 0, z: 40, kind: 'technique' },
  ...DWELLINGS.map((d, i) => ({ x: d.x + d.sx * (d.kind === 'barn' ? 0.3 : 0.22), y: 0, z: d.z, kind: ['rest', 'rest', 'spell', 'rest', 'technique', 'spell', 'technique', 'rest'][i] }))];

/** What the army left. More of it than in the first country, and in no better order. */
export const OLD_MACHINES = Object.freeze({
  ballistas: Object.freeze([{ id: 'park-near', x: -46, z: 37, yaw: -0.6 }, { id: 'park-far', x: -62, z: 45, yaw: 0.5 }, { id: 'quarters', x: -20, z: -51, yaw: Math.PI }, { id: 'inn-yard', x: 59, z: 14, yaw: Math.PI / 2 }].map(Object.freeze)),
  rumours: Object.freeze([{ id: 'mere', x: 9, z: 5, yaw: 0.7 }, { id: 'pinewood', x: 21, z: -74, yaw: 2.6 }, { id: 'stable', x: 86, z: 11, yaw: 1.4 }, { id: 'old-wall', x: -30, z: 90, yaw: -2.6 }, { id: 'smoke', x: -66, z: -50, yaw: -1 }].map(Object.freeze)),
  real: 2,
});

// --- the Mere: ice, with slabs of itself on end ---------------------------------------------------------------
for (const [x, z, sx, h, sz] of [[-9, 8.5, 3, 1.3, 1.5], [11.5, -9.5, 1.6, 1.4, 3], [-12, -8, 1.8, 1.2, 2.2], [3, 15.5, 2.6, 1.2, 1.5]]) solids.push(box(`slab-${next()}`, x, 0, z, sx, h, sz, { kind: 'ice' }));

// --- the Long Way Round, its stable and its yard ---------------------------------------------------------------
for (const d of DWELLINGS) raise(d);
prop('cart', 74.6, 7.4, { facing: 0.0 }); prop('barrel', 55.4, 5.6); prop('barrel', 55.2, 6.6); prop('woodpile', 73.6, -4, { length: 2.4 }); prop('lantern', 61, -7.4); prop('lantern', 67.4, 7.6); prop('sacks', 78, 4.6);
fence(50, -12, 50, 12, 1.05, 'fieldwall'); fence(92, -14, 92, 14, 1.05, 'fieldwall');

// --- the Shrine ------------------------------------------------------------------------------------------------
terrace('shrine', 54, 40, 22, 20, 0, YARD, 'stone');
wayUp('shrine-west', '+x', 39.5, 40, 8, 7, 0, YARD); wayUp('shrine-east', '-x', 68.5, 40, 8, 7, 0, YARD); wayUp('shrine-north', '+z', 54, 26.5, 8, 7, 0, YARD);
for (const [i, x] of [47, 54, 61].entries()) for (const z of [34, 46]) if (!(i === 1 && z === 34)) solids.push(box(`column-${x}-${z}`, x, YARD, z, 1.2, (x + z) % 4 === 1 ? 1.4 : 4.2, 1.2, { kind: 'pier', broken: (x + z) % 4 === 1 }));
wall(44, 49.4, 51, 49.4, 3.4, 'ruin', { y: YARD, thick: 1 }); wall(57, 49.4, 64, 49.4, 4.8, 'ruin', { y: YARD, thick: 1 });
prop('brazier', 50.5, 40, { y: YARD }); prop('brazier', 57.5, 40, { y: YARD });

// --- the Hamlet ------------------------------------------------------------------------------------------------
solids.push(box('well', 20.4, 0, 54, 1.9, 1, 1.9, { kind: 'well' }));
prop('woodpile', 20.6, 73.5, { length: 2.4 }); prop('barrel', 17.6, 56.2); prop('lantern', 20.4, 66.4); prop('crate', 24, 72.4, { stack: true });

// --- the Old Wall: one long wall once --------------------------------------------------------------------------
for (const [a, b, h] of [[-78, -66, 3], [-51, -42, 4.8], [-40, -26, 2.8], [-22, -14, 5.2], [-13, -4, 3.4], [4, 16, 4.4], [20, 34, 2.8], [38, 49, 5], [64, 76, 3.2]]) fence(a, 80, b, 80, h, 'ruin', { thick: 1.4 });
for (const [x, z, sx, h, sz] of [[-32, 84.5, 3.2, 1.3, 1.8], [19, 83, 2, 1.4, 2.6], [-71, 84, 2.8, 1.2, 1.7], [36, 76.4, 2.2, 1.1, 1.8]]) solids.push(box(`fall-${next()}`, x, 0, z, sx, h, sz, { kind: 'rubble' }));

// --- the Engine Park, inside what is left of its fence ----------------------------------------------------------
wall(-70, 33, -70, 52, 2, 'palisade', { thick: 0.4 }); wall(-68, 54, -54, 54, 2, 'palisade', { thick: 0.4 });
prop('cart', -54, 36, { facing: 0.4 }); prop('crate', -66, 37, { stack: true }); prop('crate', -52.5, 50.4); prop('anvil', -57, 41.6); prop('rack', -67.6, 48, { facing: Math.PI / 2 }); prop('brazier', -52, 42); prop('woodpile', -60.6, 51.6, { length: 2.4 });

// --- the Watchtower --------------------------------------------------------------------------------------------
terrace('bank', -68, 0, 30, 22, 0, YARD, 'grass');
wayUp('bank-east', '-x', -49.5, 0, 8, 7, 0, YARD); wayUp('bank-west', '+x', -86.5, 0, 8, 7, 0, YARD);
{
  const on = { y: YARD, thick: 1 };
  wall(-75, -5.5, -75, 5.5, 7.6, 'ruin', on); wall(-74.5, -5.5, -65, -5.5, 6.2, 'ruin', on); wall(-74.5, 5.5, -65, 5.5, 4.4, 'ruin', on);
  wall(-65, -5, -65, -1.9, 5.2, 'ruin', on); wall(-65, 1.9, -65, 5, 3.6, 'ruin', on);
  solids.push(box(`fall-${next()}`, -60, YARD, 7, 3, 1.2, 1.7, { kind: 'rubble' })); prop('brazier', -73, 3.6, { y: YARD }); prop('barrel', -73.2, -3.8, { y: YARD });
}

// --- the Winter Quarters ---------------------------------------------------------------------------------------
for (const [x, z, facing, side] of [[-31, -58, Math.PI / 2, 'attack'], [-31, -67, Math.PI / 2, 'attack'], [-29, -76, Math.PI / 2, 'defend'], [-10, -60, -Math.PI / 2, 'attack'], [-10, -69, -Math.PI / 2, 'defend'], [-11, -78, -Math.PI / 2, 'attack']]) prop('tent', x, z, { facing, side });
prop('brazier', -23.5, -61); prop('brazier', -16.5, -71); prop('standard', -20, -81); prop('rack', -25.6, -71.6, { facing: Math.PI / 2 }); prop('sacks', -15.4, -63.6); prop('anvil', -24.4, -77.8);
for (const [x, z] of [[-31, -48], [-11, -48]]) prop('stakes', x, z, { length: 4 });

// --- the country between: walls, hedges gone to sticks, stones, and pines by a rule ------------------------------
for (const [x0, z0, x1, z1] of [[36, -28, 36, -8], [30, -48, 44, -48], [-42, -26, -26, -26], [-40, 14, -40, 30], [34, 14, 34, 26], [-34, 50, -14, 50], [78, 24, 92, 24], [-88, 24, -74, 24]]) fence(x0, z0, x1, z1, 1.05, 'fieldwall', { thick: 0.6 });
const spoken = [...PICKUP_SPOTS, ...OLD_MACHINES.ballistas, ...OLD_MACHINES.rumours, ...ROADS];
const open = (x, z, by, room = 3) => !inRoad(x, z, by + 1.7) && spoken.every((p) => Math.hypot(p.x - x, p.z - z) > room + by) && Math.hypot(x, z) > MERE.radius + 3
  && !solids.some((s) => Math.abs(x - s.center[0]) < s.size[0] / 2 + by + 1.2 && Math.abs(z - s.center[2]) < s.size[2] / 2 + by + 1.2) && !DWELLINGS.some((d) => Math.abs(x - d.x) < d.sx / 2 + 2.6 && Math.abs(z - d.z) < d.sz / 2 + 3.4);
for (const [x, z, s] of [[40, -20, 2.2], [-38, 4, 2.4], [96, -30, 2.6], [-94, -34, 2.4], [-88, 60, 2.2], [88, 62, 2.5], [4, -92, 2], [42, 8, 1.8], [-28, 28, 2], [30, 34, 2.1], [70, -62, 2.3], [-46, -78, 2.4], [-14, 98, 2.2], [56, 92, 2.2]])
  if (open(x, z, s * 0.7, 4)) solids.push(box(`boulder-${next()}`, x, 0, z, s * 1.25, s, s * 1.15, { kind: 'boulder' }));
for (let i = 0; i < 300; i += 1) {
  const a = i * 2.39996 + 0.4, r = 34 + Math.sqrt(i / 300) * 88, x = +(Math.sin(a) * r).toFixed(2), z = +(-Math.cos(a) * r).toFixed(2);
  // (thickest on the high ground to the north-east and north-west; elsewhere they stand about in ones and twos)
  const wood = Math.max(0, 1 - Math.hypot(x - 24, z + 74) / 30) + Math.max(0, 1 - Math.hypot(x + 68, z + 58) / 30) + Math.max(0, 1 - Math.hypot(x - 88, z + 48) / 26);
  if ((i * 7919 % 100) / 100 > 0.14 + wood * 1.5) continue;
  if (open(x, z, 0.8, 3.4)) tree(x, z, 1.2 + (i % 5) * 0.16, i % 9 === 4 ? 'dead' : 'pine');
}

for (const road of ROADS) {
  const [dx, dz] = [Math.sin(road.angle), -Math.cos(road.angle)], [ax, az] = [-dz, dx];
  for (const side of [-1, 1]) {
    const [x, z] = [dx * (ARRIVE - 5) + ax * side * 4, dz * (ARRIVE - 5) + az * side * 4];
    solids.push(box(`waystone-${next()}`, x, 0, z, 0.8, 2.3, 0.8, { kind: 'waystone' })); prop('pennant', x, z, { y: 2.3, side: side > 0 ? 'attack' : 'defend', height: 1.5 });
  }
}

const laid = finish({ ring: RING, dwellings: DWELLINGS, named: [['tower-door', -65, 0], ['tower', -70, 0], ['shrine-mid', 54, 40], ['wall-gap', 0, 80]] });

export const COLD_SHOULDER = Object.freeze({
  id: 'cold-shoulder',
  name: 'The Cold Shoulder',
  floors: laid.floors, ramps: laid.ramps, solids: laid.solids, props: laid.props,
  spawnPoints: Object.freeze(ROADS.map((r) => Object.freeze({ x: r.x, y: 0, z: r.z, yaw: Math.atan2(r.x, r.z), road: r.name }))),
  navigation: Object.freeze({ nodes: laid.nodes }),
  edge: Object.freeze({
    center: Object.freeze({ x: 0, z: 0 }),
    defaultCompetitors: 10,
    sight: 58, wary: 10, forage: 34,
    finds: Object.freeze(PICKUP_SPOTS.map(Object.freeze)), ultimates: 3,
    oldMachines: OLD_MACHINES,
    lastGrounds: Object.freeze([{ x: 0, z: 0 }, { x: 54, z: 40 }, { x: -20, z: -64 }, { x: 20, z: 61.5 }, { x: -53, z: 42 }].map(Object.freeze)),
    stages: Object.freeze([[0, RING], [28, RING], [64, 74], [82, 74], [110, 46], [127, 46], [152, 26], [168, 26], [190, 13], [208, 13], [228, 7]].map(([second, radius]) => Object.freeze({ second, radius }))),
  }),
  abyssY: -9,
});
export { WALL, doorOffset };
