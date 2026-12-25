import { box, dwellingsFrom, layoutKit } from './countryKit.mjs';

export { DOORWAY, WALL, doorOffset } from './countryKit.mjs';

// The Standing Ground: Edge of Victory's own country. Twelve roads come in from all round to a keep that fell long
// ago, and twelve knights come in by them, one to each road. North is -z, east is +x, as on the map in the corner.
//
//   the Broken Court   the keep's walls round a raised yard, at the middle of everything; a way up on each side
//   the Henge          (north-west) ten stones in a ring, older than the keep
//   the Chapel         (north-east) a nave without a roof, and its yard
//   the Village        (south-east) six cottages round a green
//   the Muster Field   (south) the camp the keep was taken from, and what was left behind
//   the Hill Fort      (west) two banks, one inside the other, with timber on them
//   the Orchard        (south-west), the Pinewood (north), the Beacon (east), the Sheepfold, the Quarry stones
//
// The cottages, the Tithe Barn and the lone huts can be walked into (DWELLINGS): a doorway, a room, and something worth
// having in it. Old siege engines stand about the country: three ballistas everyone can see on the map, and a
// SO-FIST-ICATION or two that are only a rumour until somebody goes and looks (`edge.oldMachines`).
//
// Everything that looks solid is, and nothing invisible stands in anyone's way: what keeps a knight here is
// shared/sim/edgeOfVictory.mjs's business, and it is not a wall. Current layout (provisional).

export const STANDING_GROUND_HALF = 150;
export const COURT_Y = 1.2;
const RING = 130, ARRIVE = 119;

/** The twelve roads, clockwise from the north. `x`, `z`: where a knight sets foot on the field by it. */
export const ROADS = Object.freeze(['the North Road', "the Pilgrims' Way", "the Shepherds' Track", 'the East Road',
  "the Millers' Lane", "the Drovers' Road", "the King's Road", "the Carters' Road", "the Foresters' Path",
  'the West Road', 'the Quarry Road', 'the Old Road'].map((name, i) => {
  const a = i * Math.PI / 6;
  return Object.freeze({ name, angle: a, x: Math.sin(a) * ARRIVE, z: -Math.cos(a) * ARRIVE });
}));

/** The places a knight would name, for the map and for whoever draws them. */
export const LANDMARKS = Object.freeze([
  { id: 'court', name: 'The Broken Court', x: 0, z: 0 },
  { id: 'henge', name: 'The Henge', x: -62, z: -58 },
  { id: 'chapel', name: 'The Chapel', x: 62, z: -62 },
  { id: 'village', name: 'The Village', x: 66, z: 50 },
  { id: 'camp', name: 'The Muster Field', x: -8, z: 82 },
  { id: 'fort', name: 'The Hill Fort', x: -80, z: 12 },
  { id: 'barn', name: 'The Tithe Barn', x: 68, z: -10 },
].map((l) => Object.freeze(l)));

/** Every road's line over the ground, [x, z] points from the edge of the country inward (drawn, and kept clear). */
export const ROAD_LINES = Object.freeze(ROADS.map((road, i) => {
  const [dx, dz] = [Math.sin(road.angle), -Math.cos(road.angle)];
  const at = (r, off = 0) => [dx * r - dz * off, dz * r + dx * off];
  // the four great roads run straight to the court's ways up; the others join the ring road round its foot; the
  // Millers' Lane goes through the village
  const points = i === 4 ? [at(149), at(ARRIVE), [92, 55], [78, 51], [58, 44], [57.5, 33], [31, 18]]
    : i % 3 === 0 ? [at(149), at(ARRIVE), at(80, 0.6), at(50, -0.5), at(29)]
      : [at(149), at(ARRIVE), at(78, i % 2 ? 3 : -3), at(54), at(36)];
  return Object.freeze({ name: road.name, points: Object.freeze(points) });
}));
export const RING_ROAD = Object.freeze(Array.from({ length: 25 }, (_, i) => [Math.sin(i / 24 * Math.PI * 2) * 35, -Math.cos(i / 24 * Math.PI * 2) * 35]));
const { solids, terrace, wayUp, wall, fence, raise, tree, prop, inRoad, next, finish } = layoutKit({ half: STANDING_GROUND_HALF, lines: [...ROAD_LINES.map((l) => l.points), RING_ROAD] });

/** Its buildings (countryKit.mjs dwellingsFrom). */
export const DWELLINGS = dwellingsFrom([
  ['cottage-0', 'cottage', 50, 40, 8, 6, ['+z'], 'thatch'], ['cottage-1', 'cottage', 66, 34, 9, 6, ['+z', '-z'], 'thatch'],
  ['cottage-2', 'cottage', 82, 42, 6.6, 8, ['-z'], 'slate'], ['cottage-3', 'cottage', 84, 60, 7, 7, ['-z'], 'thatch'],
  ['cottage-4', 'cottage', 67, 68, 9, 6, ['-z', '+z'], 'slate'], ['cottage-5', 'cottage', 48, 60, 7, 6, ['-z'], 'thatch'],
  ['tithe-barn', 'barn', 68, -10, 14, 8.4, ['-z', '+z'], 'thatch'],
  ['woodcutters', 'hut', -29, -66, 6.4, 6, ['+z'], 'slate'], ['shepherds', 'hut', 59, 90, 6.4, 6, ['-z'], 'thatch'],
  ['lodge', 'hut', -66, -22, 7.4, 6, ['-z', '+z'], 'slate'], ['charcoal-burners', 'hut', -30, 62, 6.4, 6, ['+z'], 'thatch'],
]);

// what lies where: a book or a spell a little way in along each road, so nobody walks far with nothing; something in
// every room; and the places that might have an ultimate, of which only two or three do
const PICKUP_SPOTS = [...ROADS.map((r, i) => { const a = r.angle + (i === 9 ? 0.23 : i % 2 ? 0.07 : -0.07); return { x: +(Math.sin(a) * 97).toFixed(2), y: 0, z: +(-Math.cos(a) * 97).toFixed(2), kind: i % 2 ? 'technique' : 'spell' }; }),
  { x: 0, y: COURT_Y, z: 0, kind: 'ultimate' }, { x: -62, y: 0, z: -58, kind: 'ultimate' }, { x: 58.5, y: 0, z: -67.5, kind: 'ultimate' }, { x: 99, y: 0, z: -19, kind: 'ultimate' }, { x: -82, y: 2.4, z: 12, kind: 'ultimate' },
  { x: 66, y: 0, z: 50, kind: 'spell' }, { x: -7, y: 0, z: 82, kind: 'technique' }, { x: -58, y: 0, z: 66, kind: 'spell' }, { x: 34, y: 0, z: -28, kind: 'technique' }, { x: -34, y: 0, z: 8, kind: 'spell' },
  ...DWELLINGS.map((d, i) => ({ x: d.x + d.sx * (d.kind === 'barn' ? 0.3 : 0.22), y: 0, z: d.z, kind: ['rest', 'spell', 'technique', 'rest', 'spell', 'technique', 'ultimate', 'rest', 'spell', 'technique', 'rest'][i] }))];

/** The old siege engines. The ballistas are on everyone's map; of the rumours, only `real` of them are true. */
export const OLD_MACHINES = Object.freeze({
  ballistas: Object.freeze([{ id: 'camp', x: -7, z: 67, yaw: 0 }, { id: 'fort', x: -65.5, z: 23.5, y: 1.2, yaw: -Math.PI / 2 }, { id: 'east-field', x: 84, z: -31, yaw: Math.PI / 2 }].map(Object.freeze)),
  rumours: Object.freeze([{ id: 'quarry', x: -88, z: -24, yaw: -2 }, { id: 'orchard', x: -88, z: 82, yaw: -2.4 }, { id: 'glade', x: 13, z: -51, yaw: 3 }, { id: 'fold', x: 40, z: 78, yaw: 0.4 }, { id: 'long-meadow', x: 97, z: 15, yaw: 1 }].map(Object.freeze)),
  real: 2,
});

// --- the Broken Court -------------------------------------------------------------------------------------------
terrace('court', 0, 0, 44, 44, 0, COURT_Y, 'stone');
for (const [dir, x, z] of [['+z', 0, -25.5], ['-z', 0, 25.5], ['-x', 25.5, 0], ['+x', -25.5, 0]]) wayUp(`court-way${dir}`, dir, x, z, 9, 7, 0, COURT_Y);
{
  const y = COURT_Y, on = { y, thick: 1.3 };
  // the curtain: what is left of it, each length its own height, with the four gates open and two breaches
  for (const [a, b, h] of [[-21, -14, 4.6], [-14, -6.5, 2.7], [6.5, 11, 3.6], [14.5, 21, 5.4]]) wall(a, -21, b, -21, h, 'ruin', on);
  for (const [a, b, h] of [[-21, -16, 3.2], [-12, -6.5, 4.4], [6.5, 14, 5.2], [14, 21, 2.6]]) wall(a, 21, b, 21, h, 'ruin', on);
  for (const [a, b, h] of [[-19.6, -13, 5.2], [-13, -6.5, 3], [6.5, 12, 2.4], [15.5, 19.6, 4.8]]) wall(21, a, 21, b, h, 'ruin', on);
  for (const [a, b, h] of [[-19.6, -15.5, 4], [-11.5, -6.5, 2.4], [6.5, 13, 4.8], [13, 19.6, 3.4]]) wall(-21, a, -21, b, h, 'ruin', on);
  // the hall along the north side: two rows of piers and the wall behind the high table
  for (const x of [-12, -6.5, 6.5, 12]) solids.push(box(`pier-${x}`, x, y, -12.5, 1.3, x === 6.5 ? 1.5 : 4.4, 1.3, { kind: 'pier', broken: x === 6.5 }));
  for (const [x, h] of [[-12, 1.1], [12, 4.4]]) solids.push(box(`pier-south-${x}`, x, y, 11.5, 1.3, h, 1.3, { kind: 'pier', broken: h < 2 }));
  // fallen stone for cover, none of it in the middle: the middle is where a last fight is fought
  for (const [x, z, sx, h, sz] of [[-14.5, 3.5, 3, 1.3, 1.6], [14, -4.5, 1.6, 1.4, 3.2], [9.5, 14.5, 3.4, 1.2, 1.5], [-9, 15.5, 1.8, 1.4, 1.8]])
    solids.push(box(`fall-${next()}`, x, y, z, sx, h, sz, { kind: 'rubble' }));
  for (const [x, z] of [[-5.6, -20], [5.6, -20], [-5.6, 20], [5.6, 20]]) prop('brazier', x, z, { y });
  prop('rack', -19.7, 9.6, { y, facing: Math.PI / 2 }); prop('barrel', 19.4, 16.8, { y }); prop('crate', 19.3, -17.2, { y, stack: true });
}

// --- the Henge --------------------------------------------------------------------------------------------------
for (let i = 0; i < 10; i += 1) {
  const a = i / 10 * Math.PI * 2 + 0.31;
  solids.push(box(`stone-${i}`, -62 + Math.cos(a) * 13.5, 0, -58 + Math.sin(a) * 13.5, 1.5, i === 3 ? 1.2 : 3.6 + (i % 3) * 0.5, 1.5, { kind: 'standing', facing: -a - Math.PI / 2, fallen: i === 3 }));
}
for (const [x, z] of [[-81, -40], [-50, -84], [-86, -66]]) solids.push(box(`outlier-${next()}`, x, 0, z, 1.3, 2.4, 1.3, { kind: 'standing', facing: 0 }));

// --- the Chapel -------------------------------------------------------------------------------------------------
wall(51, -77, 51, -66, 5.2); wall(51, -62.5, 51, -50, 3.4);
wall(66, -77, 66, -69, 2.6); wall(66, -64.5, 66, -50, 4.8);
wall(51.4, -77, 65.6, -77, 7.2, 'ruin', { thick: 1 });
wall(51.4, -50, 56, -50, 4.2); wall(61, -50, 65.6, -50, 5.6);
for (const z of [-71, -64, -57]) for (const x of [55, 62]) solids.push(box(`nave-${x}${z}`, x, 0, z, 0.9, (x + z) % 2 ? 1.3 : 3.4, 0.9, { kind: 'pier', broken: Boolean((x + z) % 2) }));
fence(44, -44, 58, -44, 1.05, 'fieldwall'); fence(63, -44, 76, -44, 1.05, 'fieldwall'); fence(76.4, -76, 76.4, -44, 1.05, 'fieldwall');
for (let i = 0; i < 9; i += 1) solids.push(box(`grave-${i}`, 70 + (i % 3) * 2.4 - 1.3, 0, -71 + Math.floor(i / 3) * 5, 0.75, 1.05, 0.24, { kind: 'grave' }));

// --- the Village ------------------------------------------------------------------------------------------------
for (const d of DWELLINGS) raise(d);
solids.push(box('well', 74.5, 0, 57.5, 1.9, 1, 1.9, { kind: 'well' }));
prop('cart', 56, 65.5, { facing: Math.PI / 2 }); prop('barrel', 61, 38.2); prop('barrel', 61.8, 37.9); prop('woodpile', 51.5, 35.6, { length: 2.4 });
prop('sacks', 78.2, 47); prop('crate', 78.4, 64.8, { stack: true }); prop('lantern', 61.5, 47.5); prop('lantern', 72, 62.5);
fence(41, 46, 41, 56, 1.05, 'fieldwall'); fence(90, 47, 90, 55, 1.05, 'fieldwall');

// --- the Muster Field -------------------------------------------------------------------------------------------
for (const [x, z, facing, side] of [[-24, 74, Math.PI / 2, 'attack'], [-24, 82, Math.PI / 2, 'attack'], [-23, 90, Math.PI / 2, 'defend'],
  [8, 73, -Math.PI / 2, 'attack'], [9, 82, -Math.PI / 2, 'defend'], [8, 91, -Math.PI / 2, 'attack']]) prop('tent', x, z, { facing, side });
prop('cart', -16, 69, { facing: 0 }); prop('cart', 9, 98, { facing: Math.PI / 2 }); prop('anvil', -18.5, 78.5); prop('rack', -19.8, 86, { facing: Math.PI / 2 });
prop('brazier', -15, 75.5); prop('brazier', 1.5, 88.5); prop('standard', -16, 92); prop('standard', 2, 72);
for (const [x, z] of [[-22, 62], [-15, 60.5], [-7.5, 60], [7, 62]]) prop('stakes', x, z, { length: 4 });
prop('target', -31, 78, { facing: Math.PI / 2 }); prop('target', -31, 82, { facing: Math.PI / 2 }); prop('woodpile', 4.2, 78.5, { length: 2.4 });

// --- the Hill Fort ----------------------------------------------------------------------------------------------
terrace('bank', -80, 12, 40, 36, 0, 1.2, 'grass');
terrace('fort-yard', -82, 12, 20, 18, 1.2, 2.4, 'grass');
wayUp('bank-east', '-x', -56, 12, 8, 8, 0, 1.2); wayUp('bank-north', '+z', -80, -9.5, 8, 7, 0, 1.2); wayUp('bank-south', '-z', -80, 33.5, 8, 7, 0, 1.2);
wayUp('bank-west', '+x', -103.5, 12, 7, 7, 0, 1.2);
wayUp('yard-east', '-x', -68.75, 12, 6, 6.5, 1.2, 2.4); wayUp('yard-west', '+x', -95, 12, 5, 6, 1.2, 2.4);
{
  const p = { y: 2.4, thick: 0.4 };
  wall(-92, 3.2, -84, 3.2, 2, 'palisade', p); wall(-79, 3.2, -72, 3.2, 2, 'palisade', p); wall(-92, 20.8, -86, 20.8, 2, 'palisade', p); wall(-81, 20.8, -72, 20.8, 2, 'palisade', p);
  prop('brazier', -90.5, 18.8, { y: 2.4 }); prop('ore', -74.2, 5, { y: 2.4 });
}

// --- between them: the orchard, the pinewood, the beacon, field walls, hedges, lone trees and great stones ---------
for (let i = 0; i < 5; i += 1) for (let j = 0; j < 4; j += 1) if ((i * 7 + j * 3) % 6) tree(-78 + i * 7.5 + (j % 2) * 1.4, 56 + j * 8 + (i % 2), 1.05 + ((i + j) % 3) * 0.12, 'oak');
fence(-84, 50, -60, 50, 1.05, 'fieldwall'); fence(-54, 50, -42, 50, 1.05, 'fieldwall'); fence(-41, 54, -41, 80, 1.6, 'hedge', { thick: 1.1 });
for (let i = 0; i < 46; i += 1) {
  // (the wood: scattered by a rule, not by chance, so every host grows the same one; the road through it is kept clear)
  const a = i * 2.39996, r = 5 + Math.sqrt(i) * 4.1;
  const x = Math.cos(a) * r * 1.15 + 2, z = -83 + Math.sin(a) * r * 0.82;
  if (PICKUP_SPOTS.some((p) => Math.hypot(p.x - x, p.z - z) < 2.2)) continue;
  tree(+x.toFixed(2), +z.toFixed(2), 1.35 + (i % 5) * 0.13, 'pine');
}
{ // the Beacon: a stump of a watchtower over the East Road, its door to the west, and the rest of it on the ground
  wall(94, -26, 94, -20.5, 6.2, 'ruin', { thick: 1 }); wall(94, -17.5, 94, -12, 5, 'ruin', { thick: 1 }); wall(94.5, -26, 104, -26, 7.4, 'ruin', { thick: 1 });
  wall(94.5, -12, 104, -12, 5.6, 'ruin', { thick: 1 }); wall(104, -25.5, 104, -12.5, 8.2, 'ruin', { thick: 1 });
  for (const [x, z, sx, h, sz] of [[88, -8.5, 3.4, 1.3, 2], [90.5, -29.5, 2.2, 1.6, 2.6], [99, -7.5, 2.6, 1.1, 1.8]]) solids.push(box(`fall-${next()}`, x, 0, z, sx, h, sz, { kind: 'rubble' }));
  prop('brazier', 101.8, -23.8); prop('barrel', 102.4, -14.2);
}
for (const [x0, z0, x1, z1, kind] of [[28, 30, 28, 46, 'hedge'], [36, -20, 58, -20, 'hedge'], [64, -20, 80, -20, 'fieldwall'], [36, -20.5, 36, -36, 'fieldwall'],
  [-36, -30, -36, -12, 'hedge'], [-54, -26, -40, -26, 'fieldwall'], [40, 14, 62, 14, 'fieldwall'], [67, 14, 84, 14, 'hedge'], [-38, 36, -22, 36, 'hedge'],
  [14, 40, 14, 54, 'fieldwall'], [30, 84, 50, 84, 'fieldwall'], [50, 84.5, 50, 98, 'fieldwall'], [30, 98, 30, 88, 'fieldwall'], [24, -56, 24, -42, 'hedge'], [-28, -52, -14, -52, 'fieldwall']])
  fence(x0, z0, x1, z1, kind === 'hedge' ? 1.6 : 1.05, kind, { thick: kind === 'hedge' ? 1.1 : 0.6 });
for (const [x, z, s] of [[-96, -30, 2.6], [-103, -38, 2], [-92, -39, 1.7], [34, 62, 1.8], [-34, 14, 2.2], [44, -4, 2.3], [98, 30, 2.4], [-52, 98, 2.1], [36, -88, 2.2], [92, -44, 2.4], [18, 104, 1.9], [-106, 48, 2.2], [-38, -96, 2], [68, 92, 2.2], [-26, 43, 1.8]])
  if (!inRoad(x, z, 1.6 + s * 0.6)) solids.push(box(`boulder-${next()}`, x, 0, z, s * 1.25, s, s * 1.15, { kind: 'boulder' }));
for (const [x, z, s] of [[34, 22, 1.5], [-30, -36, 1.6], [42, -10, 1.4], [76, 26, 1.5], [-44, 28, 1.4], [28, -30, 1.5], [-26, 52, 1.4], [38, 72, 1.6], [92, 76, 1.5], [86, -82, 1.5], [-104, -10, 1.4], [-98, 74, 1.6], [104, 50, 1.5],
  [-60, -92, 1.6], [44, -98, 1.5], [-66, 100, 1.5], [106, -36, 1.4], [-48, 2, 1.5], [22, 66, 1.4], [-92, -82, 1.5], [58, 4, 1.5]]) tree(x, z, s, 'oak');

// --- the roads: a pair of waystones and a fire where each comes onto the field, and the line it takes to the court ----
for (const road of ROADS) {
  const [dx, dz] = [Math.sin(road.angle), -Math.cos(road.angle)], [ax, az] = [-dz, dx];
  for (const side of [-1, 1]) {
    solids.push(box(`waystone-${next()}`, dx * (ARRIVE - 5) + ax * side * 4, 0, dz * (ARRIVE - 5) + az * side * 4, 0.8, 2.3, 0.8, { kind: 'waystone' }));
    prop('pennant', dx * (ARRIVE - 5) + ax * side * 4, dz * (ARRIVE - 5) + az * side * 4, { y: 2.3, side: side > 0 ? 'attack' : 'defend', height: 1.5 });
  }
}

// nothing stands in a road, on another thing, or where a knight sets foot: asked once here, held to by its test
const laid = finish({ ring: RING, dwellings: DWELLINGS, named: [['chapel-west', 51, -64.2], ['chapel-east', 66, -66.8], ['chapel-south', 58.5, -50], ['nave', 58.5, -60], ['nave-north', 58.5, -74], ['beacon-door', 94, -19], ['beacon', 97.4, -19]] });
export const STANDING_GROUND_SOLIDS = laid.solids;

const spawn = (x, z) => ({ x, y: 0, z, yaw: Math.atan2(x, z) });

export const STANDING_GROUND = Object.freeze({
  id: 'standing-ground',
  name: 'The Standing Ground',
  floors: laid.floors, ramps: laid.ramps, solids: laid.solids, props: laid.props,
  spawnPoints: Object.freeze(ROADS.map((r) => Object.freeze({ ...spawn(r.x, r.z), road: r.name }))),
  navigation: Object.freeze({ nodes: laid.nodes }),
  // Edge of Victory here (shared/sim/edgeOfVictory.mjs edgeRulesFor): the ring waits, closes, and waits again, each
  // time with the next one marked, toward one of five grounds nobody is told of
  edge: Object.freeze({
    center: Object.freeze({ x: 0, z: 0 }),
    defaultCompetitors: 12,
    sight: 62, wary: 10, forage: 34,
    finds: Object.freeze(PICKUP_SPOTS.map(Object.freeze)), ultimates: 3,
    oldMachines: OLD_MACHINES,
    lastGrounds: Object.freeze([{ x: 0, z: 0 }, { x: -62, z: -58 }, { x: 66, z: 50 }, { x: -7, z: 82 }, { x: 57, z: -32 }].map(Object.freeze)),
    stages: Object.freeze([[0, RING], [30, RING], [70, 86], [88, 86], [120, 52], [138, 52], [165, 28], [182, 28], [205, 13], [225, 13], [245, 7]]
      .map(([second, radius]) => Object.freeze({ second, radius }))),
  }),
  abyssY: -9,
});
