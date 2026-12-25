import { propSolids } from './props.mjs';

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

const box = (id, x, y0, z, sx, sy, sz, extra = {}) => ({ id, center: [x, y0 + sy / 2, z], size: [sx, sy, sz], material: 'stone', ...extra });
const floor = (id, x, z, sx, sz, y, material, extra = {}) => ({ id, center: [x, y - 0.15, z], size: [sx, 0.3, sz], y, material, ...extra });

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
const ALONG = [...ROAD_LINES.map((l) => l.points), RING_ROAD].flatMap((points) => points.slice(1).flatMap(([x, z], i) => {
  const [a, b] = points[i], n = Math.ceil(Math.hypot(x - a, z - b) / 0.7);
  return Array.from({ length: n }, (_, k) => [a + (x - a) * k / n, b + (z - b) * k / n]);
}));
const inRoad = (x, z, by) => ALONG.some(([a, b]) => Math.hypot(a - x, b - z) < by);

const solids = [], floors = [], ramps = [], props = [];
floors.push(floor('field', 0, 0, STANDING_GROUND_HALF * 2, STANDING_GROUND_HALF * 2, 0, 'grass'));

/** A raised yard: its top a floor, its body a solid that stops short of it (a body on top is never inside it). */
function terrace(id, x, z, sx, sz, y0, y, material) {
  floors.push(floor(id, x, z, sx, sz, y, material));
  solids.push(box(`${id}-base`, x, y0, z, sx, Math.max(0.1, y - y0 - 0.65), sz, { kind: 'terrace', drawTo: y, terrace: material }));
}
/** A way up onto one: `dir` is the way it climbs. Low walls either side keep anyone from walking in under it. */
function wayUp(id, dir, x, z, width, run, y0, y1) {
  const alongX = dir === '+x' || dir === '-x', up = dir[0] === '+';
  const [sx, sz] = alongX ? [run, width] : [width, run];
  ramps.push({ id, minX: x - sx / 2, maxX: x + sx / 2, minZ: z - sz / 2, maxZ: z + sz / 2,
    startY: up ? y0 : y1, endY: up ? y1 : y0, axis: alongX ? 'x' : 'z' });
  for (const side of [-1, 1]) {
    const off = side * (width / 2 + 0.2);
    solids.push(box(`${id}-cheek-${side}`, x + (alongX ? 0 : off), y0, z + (alongX ? off : 0),
      alongX ? run : 0.4, y1 - y0 + 0.35, alongX ? 0.4 : run, { kind: 'cheek' }));
  }
}
let serial = 0;
const wall = (x0, z0, x1, z1, height, kind = 'ruin', extra = {}) => {
  const thick = extra.thick ?? 0.8, alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
  solids.push(box(`${kind}-${serial++}`, (x0 + x1) / 2, extra.y ?? 0, (z0 + z1) / 2,
    alongX ? Math.abs(x1 - x0) : thick, height, alongX ? thick : Math.abs(z1 - z0),
    { kind, material: kind === 'palisade' ? 'timber' : kind === 'hedge' ? 'foliage' : 'stone' }));
};
// a field wall or a hedge stops either side of a road and goes on
const fence = (x0, z0, x1, z1, height, kind, extra = {}) => {
  const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0), from = alongX ? Math.min(x0, x1) : Math.min(z0, z1), to = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
  let start = null;
  for (let u = from; u <= to + 1e-6; u += 0.5) {
    const [x, z] = alongX ? [u, z0] : [x0, u], open = inRoad(x, z, 2.5);
    if (!open && start === null) start = u;
    if (start !== null && (open || u >= to - 1e-6)) {
      const end = open ? u - 0.5 : to;
      if (end - start >= 2) wall(alongX ? start : x0, alongX ? z0 : start, alongX ? end : x0, alongX ? z0 : end, height, kind, extra);
      start = null;
    }
  }
};
/** A dwelling's walls round a doorway or two, with a ceiling over them (its roof is only drawn). */
function raise(d) {
  const h = d.walls, half = DOORWAY.width / 2, plaster = { kind: 'dwelling', of: d.id, material: d.kind === 'barn' ? 'timber' : 'plaster' };
  for (const side of [-1, 1]) {
    const z = d.z + side * (d.sz / 2 - WALL / 2), at = d.x + doorOffset(d), [x0, x1] = [d.x - d.sx / 2, d.x + d.sx / 2], part = (name, a, b, y, tall) =>
      solids.push(box(`${d.id}-${name}${side}`, (a + b) / 2, y, z, b - a, tall, WALL, plaster));
    if (d.doors.includes(side > 0 ? '+z' : '-z')) { part('left', x0, at - half, 0, h); part('right', at + half, x1, 0, h); part('lintel', at - half, at + half, DOORWAY.height, h - DOORWAY.height); }
    else part('wall', x0, x1, 0, h);
    solids.push(box(`${d.id}-end${side}`, d.x + side * (d.sx / 2 - WALL / 2), 0, d.z, WALL, h, d.sz - WALL * 2, plaster));
  }
  solids.push(box(`${d.id}-ceiling`, d.x, h, d.z, d.sx, 0.3, d.sz, { ...plaster, kind: 'ceiling' }));
  // what stands in the corners furthest from the way in (the rest of the room is drawn only: kit/hollowDwelling.mjs)
  const back = d.doors.includes('-z') ? 1 : -1, stand = (piece, x, w, tall, deep, side = back) => solids.push(box(`${d.id}-${piece}${side}`, x, 0, d.z + side * (d.sz / 2 - WALL - deep / 2 - 0.02), w, tall, deep, { kind: 'furnishing', piece, of: d.id, material: 'timber' }));
  if (d.kind === 'barn') { for (const side of [-1, 1]) stand('bales', d.x - d.sx / 2 + WALL + 1, 1.9, 1.8, 2.2, side); return; }
  stand('bed', d.x - d.sx / 2 + WALL + 0.48, 0.92, 0.75, 1.9);
  stand('table', d.x + d.sx / 2 - WALL - 0.55, 0.95, 0.76, 0.7);
}
const tree = (x, z, scale, kind) => !inRoad(x, z, 2.2) && solids.push(box(`tree-${serial++}`, x, 0, z, 0.5 * scale, 4.2 * scale, 0.5 * scale,
  { kind: 'tree', tree: kind, scale, material: 'timber' }));
const prop = (kind, x, z, extra = {}) => props.push({ kind, x, z, ...extra });

/**
 * The buildings a knight can walk into: `doors` are the faces with a doorway in them (a room with two is no trap).
 * [id, what it is, x, z, width, depth, doors, roof]
 */
export const DWELLINGS = Object.freeze([
  ['cottage-0', 'cottage', 50, 40, 8, 6, ['+z'], 'thatch'], ['cottage-1', 'cottage', 66, 34, 9, 6, ['+z', '-z'], 'thatch'],
  ['cottage-2', 'cottage', 82, 42, 6.6, 8, ['-z'], 'slate'], ['cottage-3', 'cottage', 84, 60, 7, 7, ['-z'], 'thatch'],
  ['cottage-4', 'cottage', 67, 68, 9, 6, ['-z', '+z'], 'slate'], ['cottage-5', 'cottage', 48, 60, 7, 6, ['-z'], 'thatch'],
  ['tithe-barn', 'barn', 68, -10, 14, 8.4, ['-z', '+z'], 'thatch'],
  ['woodcutters', 'hut', -29, -66, 6.4, 6, ['+z'], 'slate'], ['shepherds', 'hut', 59, 90, 6.4, 6, ['-z'], 'thatch'],
  ['lodge', 'hut', -66, -22, 7.4, 6, ['-z', '+z'], 'slate'], ['charcoal-burners', 'hut', -30, 62, 6.4, 6, ['+z'], 'thatch'],
].map(([id, kind, x, z, sx, sz, doors, roof]) => Object.freeze({ id, kind, x, z, sx, sz, doors: Object.freeze(doors), roof, walls: kind === 'barn' ? 3.8 : 3 })));
export const WALL = 0.36, DOORWAY = Object.freeze({ width: 1.7, height: 2.3 });
/** Where a dwelling's doorway stands along its face, from the middle. */
export const doorOffset = (d) => (d.kind === 'barn' ? 0 : -d.sx * 0.16);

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
    solids.push(box(`fall-${serial++}`, x, y, z, sx, h, sz, { kind: 'rubble' }));
  for (const [x, z] of [[-5.6, -20], [5.6, -20], [-5.6, 20], [5.6, 20]]) prop('brazier', x, z, { y });
  prop('rack', -19.7, 9.6, { y, facing: Math.PI / 2 }); prop('barrel', 19.4, 16.8, { y }); prop('crate', 19.3, -17.2, { y, stack: true });
}

// --- the Henge --------------------------------------------------------------------------------------------------
for (let i = 0; i < 10; i += 1) {
  const a = i / 10 * Math.PI * 2 + 0.31;
  solids.push(box(`stone-${i}`, -62 + Math.cos(a) * 13.5, 0, -58 + Math.sin(a) * 13.5, 1.5, i === 3 ? 1.2 : 3.6 + (i % 3) * 0.5, 1.5, { kind: 'standing', facing: -a - Math.PI / 2, fallen: i === 3 }));
}
for (const [x, z] of [[-81, -40], [-50, -84], [-86, -66]]) solids.push(box(`outlier-${serial++}`, x, 0, z, 1.3, 2.4, 1.3, { kind: 'standing', facing: 0 }));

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
  for (const [x, z, sx, h, sz] of [[88, -8.5, 3.4, 1.3, 2], [90.5, -29.5, 2.2, 1.6, 2.6], [99, -7.5, 2.6, 1.1, 1.8]]) solids.push(box(`fall-${serial++}`, x, 0, z, sx, h, sz, { kind: 'rubble' }));
  prop('brazier', 101.8, -23.8); prop('barrel', 102.4, -14.2);
}
for (const [x0, z0, x1, z1, kind] of [[28, 30, 28, 46, 'hedge'], [36, -20, 58, -20, 'hedge'], [64, -20, 80, -20, 'fieldwall'], [36, -20.5, 36, -36, 'fieldwall'],
  [-36, -30, -36, -12, 'hedge'], [-54, -26, -40, -26, 'fieldwall'], [40, 14, 62, 14, 'fieldwall'], [67, 14, 84, 14, 'hedge'], [-38, 36, -22, 36, 'hedge'],
  [14, 40, 14, 54, 'fieldwall'], [30, 84, 50, 84, 'fieldwall'], [50, 84.5, 50, 98, 'fieldwall'], [30, 98, 30, 88, 'fieldwall'], [24, -56, 24, -42, 'hedge'], [-28, -52, -14, -52, 'fieldwall']])
  fence(x0, z0, x1, z1, kind === 'hedge' ? 1.6 : 1.05, kind, { thick: kind === 'hedge' ? 1.1 : 0.6 });
for (const [x, z, s] of [[-96, -30, 2.6], [-103, -38, 2], [-92, -39, 1.7], [34, 62, 1.8], [-34, 14, 2.2], [44, -4, 2.3], [98, 30, 2.4], [-52, 98, 2.1], [36, -88, 2.2], [92, -44, 2.4], [18, 104, 1.9], [-106, 48, 2.2], [-38, -96, 2], [68, 92, 2.2], [-26, 43, 1.8]])
  if (!inRoad(x, z, 1.6 + s * 0.6)) solids.push(box(`boulder-${serial++}`, x, 0, z, s * 1.25, s, s * 1.15, { kind: 'boulder' }));
for (const [x, z, s] of [[34, 22, 1.5], [-30, -36, 1.6], [42, -10, 1.4], [76, 26, 1.5], [-44, 28, 1.4], [28, -30, 1.5], [-26, 52, 1.4], [38, 72, 1.6], [92, 76, 1.5], [86, -82, 1.5], [-104, -10, 1.4], [-98, 74, 1.6], [104, 50, 1.5],
  [-60, -92, 1.6], [44, -98, 1.5], [-66, 100, 1.5], [106, -36, 1.4], [-48, 2, 1.5], [22, 66, 1.4], [-92, -82, 1.5], [58, 4, 1.5]]) tree(x, z, s, 'oak');

// --- the roads: a pair of waystones and a fire where each comes onto the field, and the line it takes to the court ----
for (const road of ROADS) {
  const [dx, dz] = [Math.sin(road.angle), -Math.cos(road.angle)], [ax, az] = [-dz, dx];
  for (const side of [-1, 1]) {
    solids.push(box(`waystone-${serial++}`, dx * (ARRIVE - 5) + ax * side * 4, 0, dz * (ARRIVE - 5) + az * side * 4, 0.8, 2.3, 0.8, { kind: 'waystone' }));
    prop('pennant', dx * (ARRIVE - 5) + ax * side * 4, dz * (ARRIVE - 5) + az * side * 4, { y: 2.3, side: side > 0 ? 'attack' : 'defend', height: 1.5 });
  }
}

const PROPS = Object.freeze(props.map((p, i) => Object.freeze({ id: `prop-${i}`, ...p })));
solids.push(...propSolids(PROPS));

// nothing stands in a road, on another thing, or where a knight sets foot: asked once here, held to by its test
export const STANDING_GROUND_SOLIDS = Object.freeze(solids.map(Object.freeze));

// --- where bots find their way: a lattice over the whole country, every point of it clear to stand on, and the ways up
const heightAt = (x, z) => {
  let y = 0;
  for (const f of floors) if (Math.abs(x - f.center[0]) <= f.size[0] / 2 && Math.abs(z - f.center[2]) <= f.size[2] / 2) y = Math.max(y, f.y);
  for (const r of ramps) if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
    const t = r.axis === 'x' ? (x - r.minX) / (r.maxX - r.minX) : (z - r.minZ) / (r.maxZ - r.minZ);
    y = Math.max(y, r.startY + (r.endY - r.startY) * t);
  }
  return y;
};
const clear = (x, z, y, by = 0.75) => !solids.some((s) => Math.abs(x - s.center[0]) < s.size[0] / 2 + by && Math.abs(z - s.center[2]) < s.size[2] / 2 + by
  && s.center[1] + s.size[1] / 2 > y + 0.05 && s.center[1] - s.size[1] / 2 < y + 1.8);
const nodes = [];
const node = (id, x, z) => { const y = heightAt(x, z); if (clear(x, z, y)) nodes.push(Object.freeze({ id, x, y, z })); };
const PITCH = 11.5;
for (let i = -11; i <= 11; i += 1) for (let j = -11; j <= 11; j += 1) {
  const x = (i + (j % 2 ? 0.5 : 0)) * PITCH, z = j * PITCH;
  if (Math.hypot(x, z) > RING - 4) continue;
  // (a point with something on it is moved aside rather than given up: a gap in the lattice is a place bots avoid)
  const at = [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]].find(([a, b]) => clear(x + a, z + b, heightAt(x + a, z + b)));
  if (at) node(`field-${i}-${j}`, x + at[0], z + at[1]);
}
for (const r of ramps) {
  const cx = (r.minX + r.maxX) / 2, cz = (r.minZ + r.maxZ) / 2, half = (r.axis === 'x' ? r.maxX - r.minX : r.maxZ - r.minZ) / 2;
  for (const t of [-half - 1.6, 0, half + 1.6]) node(`${r.id}${t < 0 ? '-a' : t > 0 ? '-b' : ''}`, cx + (r.axis === 'x' ? t : 0), cz + (r.axis === 'z' ? t : 0));
}
for (const [id, x, z] of [['chapel-west', 51, -64.2], ['chapel-east', 66, -66.8], ['chapel-south', 58.5, -50], ['nave', 58.5, -60], ['nave-north', 58.5, -74], ['beacon-door', 94, -19], ['beacon', 97.4, -19]]) node(id, x, z);
for (const d of DWELLINGS) {
  const at = d.x + doorOffset(d);
  node(`${d.id}-room`, at, d.z);
  node(`${d.id}-back`, d.x + d.sx * 0.2, d.z + 0.9);
  for (const door of d.doors) { const way = door === '+z' ? 1 : -1; node(`${d.id}-door${door}`, at, d.z + way * (d.sz / 2 - WALL / 2)); node(`${d.id}-out${door}`, at, d.z + way * (d.sz / 2 + 1.8)); }
}

const spawn = (x, z) => ({ x, y: 0, z, yaw: Math.atan2(x, z) });

export const STANDING_GROUND = Object.freeze({
  id: 'standing-ground',
  name: 'The Standing Ground',
  floors, ramps, solids: STANDING_GROUND_SOLIDS, props: PROPS,
  spawnPoints: Object.freeze(ROADS.map((r) => Object.freeze({ ...spawn(r.x, r.z), road: r.name }))),
  navigation: Object.freeze({ nodes: Object.freeze(nodes) }),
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
