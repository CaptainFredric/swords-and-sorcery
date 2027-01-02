import { GREENER_NAVIGATION } from './greenerNavigation.mjs';
import { GREENER_FARM_SOLIDS } from './greenerFarm.mjs';
import { OPENING, SINKING_FIELD, TREAD_MILL, MILL_SLOPES } from './greenerOpening.mjs';
function point(id, x, z, yaw = 0, y = 0) {
  return Object.freeze({ id, x, y, z, yaw });
}

function floor(id, minX, maxX, minZ, maxZ, material = 'grass', y = 0) {
  return Object.freeze({ id, center: Object.freeze([(minX + maxX) / 2, y - 0.2, (minZ + maxZ) / 2]), size: Object.freeze([maxX - minX, 0.4, maxZ - minZ]), y, material });
}

function solid(id, center, size, kind = 'field-wall', material = 'stone') {
  return Object.freeze({ id, center: Object.freeze(center), size: Object.freeze(size), kind, material });
}

const PLAYER = point('opening', 0, OPENING.startZ);
const MEETING = point('meeting', 0, -15, Math.PI);
const JUMP_APPROACH = point('jump-approach', 55, -213);
const JUMP_TAKEOFF = point('jump-takeoff', 55, -226.8);
const JUMP_LANDING = point('jump-landing', 55, -233.2);
const JUMP_EXIT = point('jump-exit', 55, -243);
const TATTLE_REVEAL = point('tattle-reveal', 30, -400);
const BRIDGE_TAKEOFF = point('bridge-takeoff', 32, -662.4, 0, 2);
const BRIDGE_LANDING = point('bridge-landing', 32, -676.1);
const FINAL = point('final', 36, -1072);
const ENTRANCE = point('complaint-entrance', 36, -1076);
// The opening: straight to Rival, over the field that lets one down and the tread mill (greenerOpening.mjs), each in the
// one gap of a field boundary. It is the mill, and not the distance, that gives the Sprint lesson its time.
const OPENING_PATH = Object.freeze([PLAYER, point('opening-field', 0, SINKING_FIELD.wallZ), point('opening-mill', 0, TREAD_MILL.centerZ, 0, TREAD_MILL.crown), MEETING]);
// The mill lane, between the sheepfold and the broken bridge: the field is walled across (1.7 m: no Jump clears it)
// but for a hedged lane run through with things to be jumped, one after another: a felled trunk, a row of bales, a hay
// wain backed against a tall fence (onto the wain, then over), and the mill brook, too wide for a running Jump (run:
// 6.0 m in the air; Sprint: 8.8 m): Sprint, then Jump. A short jump is a wade back up the cattle ford on the near
// side. The wall's far western end is open: the long way round, at a run, as every obstacle here has one.
// Spaced so that every landing, at a run or a Sprint, leaves a fair takeoff for the next (faces >= 8.5 m apart); the
// brook is 6.8 m: a running Jump falls short from anywhere, a Sprint-Jump clears it from up to 2 m back; off the wain,
// seven metres to get a Sprint going for it.
const MILL_LANE = Object.freeze({
  minX: 19, maxX: 33, centerX: 26,
  entryZ: -533, exitZ: -580.8,
  wall: Object.freeze({ z: -533, height: 1.7, thickness: 0.7, gapMinX: -84.4, gapMaxX: -78 }),
  log: Object.freeze({ minZ: -537.9, maxZ: -537, height: 0.75 }),
  bales: Object.freeze({ minZ: -547.4, maxZ: -546, height: 0.95 }),
  // the wain's bed (a floor) reaches a little past its body at the tail: one lands on the tailboard
  wain: Object.freeze({ minX: 24.3, maxX: 27.7, minZ: -559.4, maxZ: -555, bodyMaxZ: -555.6, height: 1.25 }),
  fence: Object.freeze({ minZ: -559.7, maxZ: -559.4, height: 1.75 }),
  brook: Object.freeze({ minZ: -580.8, maxZ: -574, bed: -2.2, water: -1.85 }),
  ford: Object.freeze({ minX: 29.4, maxX: 33 }),
});

// The steading, on the far bank: the bridge teaches Dash, and this is where it is used. A farmyard one crosses by its
// roofs. Bales go up like stairs to the long byre's roof; from there a Dash to the barn; three hops westward (a loaded
// wain, the granary on its staddle stones, the hay loft) while the Dash comes back (5 s); and a second Dash over the yard
// wall to the gatehouse. The two wide gaps are 10.6 m: a Sprint-Jump carries 10.0 m from the very edge, a Sprint, Jump and
// Dash from up to 2.4 m short of it; the hops are 4.5 m, a running Jump from up to 2.2 m short. Nothing under them but the
// yard: whoever falls walks back up a ramp beside the roof they fell from. The yard's wall is too tall to be jumped, and
// open at its far western end: the long way round, at a run, as every obstacle here has one.
// Each pad: { id, minX, maxX, minZ, maxZ, y } (y: its roof, the floor one stands on).
const pad = (id, minX, maxX, minZ, maxZ, y) => Object.freeze({ id, minX, maxX, minZ, maxZ, y });
const STEADING = Object.freeze({
  entryZ: -706, exitZ: -774,
  pads: Object.freeze([
    pad('bales-low', 28.5, 35.5, -712, -708, 1), pad('bales-high', 28.5, 35.5, -716, -712, 2),
    pad('byre', 28, 36, -731, -716, 3), pad('barn', 24, 38, -752, -741.6, 2.6),
    pad('wain', 14.5, 19.5, -749.4, -744, 2.4), pad('granary', 5, 10, -749.4, -744, 2.9),
    pad('loft', -13, 0.5, -752, -741.6, 2.6), pad('gatehouse', -14, 0, -773, -762.6, 2.2),
  ]),
  ramps: Object.freeze([
    Object.freeze({ id: 'steading-byre-ramp', minX: 24.5, maxX: 28, minZ: -730, maxZ: -718, axis: 'z', startY: 0, endY: 3, material: 'earth' }),
    Object.freeze({ id: 'steading-loft-ramp', minX: -16.5, maxX: -13, minZ: -756, maxZ: -744, axis: 'z', startY: 0, endY: 2.6, material: 'earth' }),
  ]),
  wall: Object.freeze({ z: -770, height: 1.9, thickness: 0.7, gapMinX: -84.4, gapMaxX: -62 }),
});
export function inSteading(x, z, margin = 0) {
  return x > -17 - margin && x < 38 + margin && z < STEADING.entryZ + margin && z > STEADING.exitZ - margin;
}

// The apparent way out: a closed field gate in the western hedgerow under a sign, LEAVE GREENER PASTURES.
const EXIT = point('exit', -80, 10, -Math.PI / 2);
const CHASE = Object.freeze([
  MEETING,
  point('escape', 12, -38),
  point('cart-gap',30,-55), point('wall-gap-west',12,-80),
  point('wall-gap-east',31,-112), point('byre-lane',31,-170),
  JUMP_APPROACH, JUMP_TAKEOFF, JUMP_LANDING, JUMP_EXIT,
  point('orchard-gap',-20,-302),
  point('fireball', -50, -320),
  TATTLE_REVEAL,
  point('sheepfold', 15, -486),
  point('dead-end-approach',15,-514), point('dead-end-takeoff',15,-516.8),
  point('dead-end-landing',15,-523.2), point('dead-end-exit',15,-530),
  point('mill-lane-entry', MILL_LANE.centerX, MILL_LANE.entryZ + 1.5), point('mill-lane-exit', MILL_LANE.centerX, MILL_LANE.exitZ - 1.8),
  point('bridge-approach', 32, -586),
  BRIDGE_TAKEOFF,
  BRIDGE_LANDING,
  point('far-bank', 32, -693),
  point('steading-entry', 32, STEADING.entryZ + 1), point('steading-exit', -6, STEADING.exitZ - 3),
  point('counterfire', -12, -830),
  point('complaint-approach', 32, -998),
  point('pride', 36, -1060),
  FINAL,
]);
const WAYPOINTS = Object.freeze(Object.fromEntries(CHASE.map(item => [item.id, item])));
let distance = 0;
const DISTANCES = Object.freeze(Object.fromEntries(CHASE.map((item, index) => {
  if (index) distance += Math.hypot(item.x - CHASE[index - 1].x, item.z - CHASE[index - 1].z);
  return [item.id, distance];
})));
const DESTINATION = Object.freeze({
  id: 'tattle-on-you',
  label: 'TATTLE ON YOU',
  entrance: ENTRANCE,
  center: Object.freeze([36, 0, -1082]),
  sign: Object.freeze({ id: 'complaint-sign', text: 'TATTLE ON YOU', center: Object.freeze([36, 5.85, -1076.65]), width: 14, height: 1.8 }),
});

// Feet positions shared by the tutorial and the physical world. The stile teaches ordinary Jump first.
// The larger broken span needs Sprint, Jump and Dash during descent with unchanged movement rules.
// An intact western footbridge remains a visible, substantial running detour.
export const GREENER_ROUTE = Object.freeze({
  playerSpawn: PLAYER,
  rivalMeeting: MEETING,
  initialDistance: PLAYER.z - MEETING.z,
  openingPath: OPENING_PATH,
  exit: EXIT,
  // where Rival waits, looking back, while the Spellblade makes for the exit
  rivalHold: point('rival-hold', 14, -46, Math.PI),
  bounds: Object.freeze({ minX: -85, maxX: 100, minZ: -1125, maxZ: 245 }),
  dimensions: Object.freeze({ width: 185, depth: 1370 }),
  chaseWaypoints: CHASE,
  waypointById: WAYPOINTS,
  routeDistances: DISTANCES,
  totalChaseDistance: distance,
  jump: Object.freeze({
    takeoff: JUMP_TAKEOFF,
    landing: JUMP_LANDING,
    waitPoint: JUMP_EXIT,
    obstacleBounds: Object.freeze({ minX: 45, maxX: 65, minZ: -230.35, maxZ: -229.65, minY: 0, maxY: 0.8 }),
  }),
  jumpReuse: Object.freeze({
    approach: WAYPOINTS['dead-end-approach'], takeoff: WAYPOINTS['dead-end-takeoff'],
    landing: WAYPOINTS['dead-end-landing'], exit: WAYPOINTS['dead-end-exit'],
    obstacleBounds: Object.freeze({minX:5,maxX:25,minZ:-520.375,maxZ:-519.625,minY:0,maxY:.8}),
    detour: point('dead-end-side-gate',26,-520),
  }),
  millLane: MILL_LANE,
  steading: STEADING,
  bridge: Object.freeze({
    centerX: 32,
    width: 12,
    failureCorridor: Object.freeze({ minX: 20, maxX: 44 }),
    ravineBounds: Object.freeze({ minZ: -679, maxZ: -661 }),
    gapBounds: Object.freeze({ minX: 26, maxX: 38, minZ: -675.5, maxZ: -663 }),
    dashStart: BRIDGE_TAKEOFF,
    dashLanding: BRIDGE_LANDING,
    waitPoint: point('bridge-wait', 32, -658.5, 0, 2),
    alternateCrossing: point('old-footbridge', -68, -670),
    alternateFootbridge: Object.freeze({
      north: point('old-footbridge-north', -68, -659),
      crossing: point('old-footbridge', -68, -670),
      south: point('old-footbridge-south', -68, -681),
      bounds: Object.freeze({ minX: -72, maxX: -64, minZ: -679, maxZ: -661 }),
    }),
    allowsOrdinaryJump: false,
  }),
  counterfire: WAYPOINTS.counterfire,
  finalStand: FINAL,
  // the final Rival's post: directly before TATTLE ON YOU, guarding its door
  finalDefense: FINAL,
  entrance: ENTRANCE,
  departure: point('departure', -12, -1068, Math.PI / 2),
  landmarks: Object.freeze({
    jump: JUMP_APPROACH,
    'jump-approach': JUMP_APPROACH,
    'pursuit-banter': point('pursuit-banter', -30, -365),
    'tattle-reveal': TATTLE_REVEAL,
    exit: EXIT,
    sheepfold: WAYPOINTS.sheepfold,
    'dead-end-approach': WAYPOINTS['dead-end-approach'],
    'dead-end-exit': WAYPOINTS['dead-end-exit'],
    fireball: WAYPOINTS.fireball,
    counterfire: WAYPOINTS.counterfire,
    complaintApproach: WAYPOINTS['complaint-approach'],
    pride: WAYPOINTS.pride,
    destination: DESTINATION,
  }),
  checkpointPositions: Object.freeze({
    opening: PLAYER,
    approach: point('approach-checkpoint', 0, -10),
    introductions: point('introductions-checkpoint', 0, -12.2),
    duel: point('duel-checkpoint', 0, -12.2),
    pursuit: point('pursuit-checkpoint', 12, -38),
    jump: JUMP_APPROACH,
    fireball: point('fireball-checkpoint', -44, -312),
    bridge: point('bridge-checkpoint', 32, -586),
    steading: point('steading-checkpoint', 32, -697),
    counterfire: point('counterfire-checkpoint', -6, -782),
    complaint: point('complaint-checkpoint', 32, -990),
    final: point('final-checkpoint', 36, -1061),
    // after a final defeat: far enough back to walk up to Rival again, never nose to nose
    rematch: point('rematch-checkpoint', 34, -1036),
  }),
});

/** How far along the opening's way to Rival a position is (metres along OPENING_PATH, at its nearest point). */
export function greenerOpeningProgress(position) {
  let best = Infinity, progress = 0, along = 0;
  for (let i = 1; i < OPENING_PATH.length; i += 1) {
    const a = OPENING_PATH[i - 1], b = OPENING_PATH[i];
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    const t = Math.max(0, Math.min(1, ((position.x - a.x) * dx + (position.z - a.z) * dz) / (length * length)));
    const gap = Math.hypot(position.x - (a.x + dx * t), position.z - (a.z + dz * t));
    if (gap < best) { best = gap; progress = along + t * length; }
    along += length;
  }
  return progress;
}

export const GREENER_TREES = Object.freeze([
  { x: -28, z: 95, scale: 1.5 }, { x: 43, z: 78, scale: 1.7 },
  { x: -44, z: 22, scale: 1.6 }, { x: 34, z: 10, scale: 1.5 },
  { x: -26, z: -22, scale: 1.8 }, { x: 60, z: -56, scale: 1.6 },
  { x: -48, z: -83, scale: 1.8 }, { x: 28, z: -131, scale: 1.6 },
  { x: -42, z: -180, scale: 1.7 }, { x: 72, z: -217, scale: 1.6 },
  { x: 72, z: -288, scale: 1.6 }, { x: -36, z: -309, scale: 1.8 },
  { x: 38, z: -585, scale: 1.7 }, { x: -53, z: -638, scale: 1.8 },
  { x: 72, z: -690, scale: 1.7 }, { x: -39, z: -745, scale: 1.7 },
  { x: 4, z: -1030, scale: 1.8 }, { x: 77, z: -1060, scale: 1.9 },
  { x: -38, z: -1099, scale: 1.7 },
  ...[-38, 33].flatMap(x=>[101,119,132].map(z=>({x,z,scale:1.4,kind:'oak'}))),
  ...[-70, -54, -38].flatMap(x => [-226, -247, -268].map(z => ({ x, z, scale: 1.35, kind: 'oak' }))),
  ...[-66, -50].flatMap(x => [98, 121, 144].map(z => ({ x, z, scale: 1.3, kind: 'oak' }))),
].map((tree, index) => Object.freeze({ id: `pasture-oak-${index}`, ...tree })));

// The field that lets one down, `sunk` metres of the way, and the slope that is always its way out.
function sunkenFloor(sunk) {
  const f = SINKING_FIELD;
  return floor('sinking-field', f.minX, f.maxX, f.slopeZ, f.maxZ, 'grass', -sunk);
}
function sunkenSlope(sunk) {
  const f = SINKING_FIELD;
  return Object.freeze({ id: 'sinking-slope', minX: f.minX, maxX: f.maxX, minZ: f.minZ, maxZ: f.slopeZ, axis: 'z', startY: 0, endY: sunk ? -sunk : 0, material: 'grass' });
}

const FLOORS = Object.freeze([
  // (the meadow is open round the field that sinks: openingFloor, and its slope, close it)
  floor('opening-meadow-north', -85, 100, SINKING_FIELD.maxZ, 245),
  floor('opening-meadow-west', -85, SINKING_FIELD.minX, SINKING_FIELD.minZ, SINKING_FIELD.maxZ),
  floor('opening-meadow-east', SINKING_FIELD.maxX, 100, SINKING_FIELD.minZ, SINKING_FIELD.maxZ),
  floor('opening-meadow', -85, 100, 40, SINKING_FIELD.minZ),
  sunkenFloor(0),
  floor('meeting-meadow', -85, 100, -35, 40),
  floor('fireball-meadow', -85, 100, -205, -35),
  floor('bridge-meadow', -85, 100, MILL_LANE.brook.maxZ, -205),
  // (the meadow is open for the mill brook across the lane; its bed lies 2.2 m down)
  floor('mill-brook-west', -85, MILL_LANE.minX, MILL_LANE.brook.minZ, MILL_LANE.brook.maxZ),
  floor('mill-brook-east', MILL_LANE.maxX, 100, MILL_LANE.brook.minZ, MILL_LANE.brook.maxZ),
  floor('bridge-meadow-south', -85, 100, -641, MILL_LANE.brook.minZ),
  floor('mill-brook-bed', MILL_LANE.minX, MILL_LANE.ford.minX, MILL_LANE.brook.minZ, MILL_LANE.brook.maxZ, 'earth', MILL_LANE.brook.bed),
  floor('mill-wain-bed', MILL_LANE.wain.minX, MILL_LANE.wain.maxX, MILL_LANE.wain.minZ, MILL_LANE.wain.maxZ, 'wood', MILL_LANE.wain.height),
  floor('bridge-bank-west', -85, 26, -661, -641),
  floor('bridge-bank-east', 38, 100, -661, -641),
  floor('bridge-north-deck', 26, 38, -663, -653, 'stone', 2),
  floor('bridge-south-deck', 26, 38, -679, -675.5, 'stone'),
  // An old intact crossing far west makes the world's ordinary running graph coherent. It is visible, real
  // stone, and a substantial detour from the chase rather than a hidden walkable floor through the broken span.
  floor('old-footbridge', -72, -64, -679, -661, 'stone'),
  floor('far-pasture', -85, 100, -805, -679),
  ...STEADING.pads.map(item => floor(`steading-${item.id}`, item.minX, item.maxX, item.minZ, item.maxZ, item.id === 'wain' || item.id === 'granary' ? 'wood' : 'thatch', item.y)),
  floor('counterfire-meadow', -85, 100, -920, -805),
  floor('complaint-approach-meadow', -85, 100, -1050, -920),
  floor('final-meadow', -85, 100, -1072, -1050),
  floor('complaint-court-west', -85, 20, -1105, -1072),
  floor('complaint-court', 20, 52, -1105, -1072, 'stone'),
  floor('complaint-court-east', 52, 100, -1105, -1072),
  floor('far-south-meadow', -85, 100, -1125, -1105),
]);

const RAMPS = Object.freeze([
  Object.freeze({ id: 'bridge-north-ramp', minX: 26, maxX: 38, minZ: -653, maxZ: -641, axis: 'z', startY: 2, endY: 0, material: 'stone' }),
  // the cattle ford: up out of the mill brook, back to its near bank
  Object.freeze({ id: 'mill-ford', minX: MILL_LANE.ford.minX, maxX: MILL_LANE.ford.maxX, minZ: MILL_LANE.brook.minZ, maxZ: MILL_LANE.brook.maxZ,
    axis: 'z', startY: MILL_LANE.brook.bed, endY: 0, material: 'earth' }),
  ...STEADING.ramps,
  sunkenSlope(0),
  ...MILL_SLOPES.map((slope, i) => Object.freeze({ id: `mill-tread-${i}`, minX: TREAD_MILL.minX - 0.3, maxX: TREAD_MILL.maxX + 0.3, ...slope, axis: 'z', material: 'wood' })),
]);

// One field boundary across the opening, west to east at about z, its pieces leaving at most one way through:
// low drystone walls (they keep the view over them), hedge stretches, rail fences; pieces meet with no gap.
function barrier(name, z, pieces) {
  const out = [];
  for (const [kind, a, b, dz = 0] of pieces) {
    if (b <= a) continue;
    const id = `opening-${name}-${kind}-${out.length}`;
    if (kind === 'hedge') out.push(solid(id, [(a + b) / 2, 1.1, z + dz], [b - a + 0.6, 2.2, 1.1], 'hedge', 'hedge'));
    else if (kind === 'fence') out.push(solid(id, [(a + b) / 2, 0.6, z + dz], [b - a + 0.4, 1.2, 0.45], 'opening-fence', 'timber'));
    else out.push(solid(id, [(a + b) / 2, 0.6, z + dz], [b - a + 0.5, 1.2, 0.7]));
  }
  return out;
}
const OPENING_BARRIERS = Object.freeze([
  // (behind where one begins: no way through)
  ...barrier('a', OPENING.hedgeZ, [['wall', -85, -40], ['hedge', -40, -16], ['wall', -16, 30], ['fence', 30, 61], ['hedge', 61, 100]]),
  ...barrier('b', SINKING_FIELD.wallZ, [['hedge', -85, -55], ['wall', -55, -24], ['fence', -24, SINKING_FIELD.minX - 1.2], ['fence', SINKING_FIELD.maxX + 1.2, 26], ['wall', 26, 60], ['hedge', 60, 100]]),
  ...barrier('c', TREAD_MILL.gateZ, [['hedge', -85, -50], ['wall', -50, -18], ['fence', -18, -4.2], ['fence', 4, 22], ['wall', 22, 62], ['hedge', 62, 100]]),
]);
// stone gateposts mark the way through to the field
const OPENING_GATEPOSTS = Object.freeze([SINKING_FIELD.minX - 0.8, SINKING_FIELD.maxX + 0.8].map((x, side) =>
  solid(`opening-gatepost-${side}`, [x, 0.9, SINKING_FIELD.wallZ], [0.9, 1.8, 0.9], 'gatepost')));
// the earth round the hole the field goes down into, below the meadow: whoever is down there leaves by the slope
const field = SINKING_FIELD, bankTop = -0.02, bankHeight = field.depth + 0.4;
const bank = (side, x, z, sx, sz) => solid(`sinking-bank-${side}`, [x, bankTop - bankHeight / 2, z], [sx, bankHeight, sz], 'sinking-bank', 'earth');
const SINKING_BANKS = Object.freeze([
  bank('west', field.minX - 0.5, (field.minZ + field.maxZ) / 2, 1, field.maxZ - field.minZ),
  bank('east', field.maxX + 0.5, (field.minZ + field.maxZ) / 2, 1, field.maxZ - field.minZ),
  bank('north', 0, field.maxZ + 0.5, field.maxX - field.minX + 2, 1),
]);
// The tread mill's frame: boarded sides to run between, the gate's two posts, and the great wheel it is geared to, standing
// beside the lane. (the renderer draws them itself: kind 'mill-tread-…')
const mill = TREAD_MILL;
const TREAD_MILL_SOLIDS = Object.freeze([
  ...[-1, 1].map(side => solid(`mill-tread-side-${side < 0 ? 'west' : 'east'}`, [side * (mill.maxX + 0.5), 0.75, mill.centerZ], [0.4, 1.5, mill.half * 2 + 1.2], 'mill-tread-side', 'timber')),
  ...[-1, 1].map(side => solid(`mill-tread-post-${side < 0 ? 'west' : 'east'}`, [side * (mill.maxX + 0.55), mill.postHeight / 2, mill.gateZ], [0.6, mill.postHeight, 0.6], 'mill-tread-post', 'timber')),
  solid('mill-tread-wheel', [5.05, 2.4, mill.centerZ - 1.2], [1.5, 4.8, 5], 'mill-tread-wheel', 'timber'),
]);
// down, until it is wound up: the one thing in the lane that is the lesson's and not the pasture's
const MILL_GATE = solid('mill-tread-gate', [0, mill.gateHeight / 2, mill.gateZ], [mill.maxX * 2 + 0.6, mill.gateHeight, 0.3], 'mill-tread-gate', 'timber');

const L = MILL_LANE, span = (a, b) => [(a + b) / 2, b - a];
const MILL_LANE_SOLIDS = Object.freeze([
  // the wall across the field (its far western end open), and the lane's hedges, down past the brook
  solid('mill-wall-west', [span(L.wall.gapMaxX, L.minX - 0.6)[0], L.wall.height / 2, L.wall.z], [span(L.wall.gapMaxX, L.minX - 0.6)[1], L.wall.height, L.wall.thickness]),
  solid('mill-wall-east', [span(L.maxX + 0.6, 99.4)[0], L.wall.height / 2, L.wall.z], [span(L.maxX + 0.6, 99.4)[1], L.wall.height, L.wall.thickness]),
  solid('mill-lane-west-hedge', [L.minX - 0.3, 1.1, span(L.brook.minZ - 0.4, L.wall.z + 0.35)[0]], [0.6, 2.2, span(L.brook.minZ - 0.4, L.wall.z + 0.35)[1]], 'hedge', 'hedge'),
  solid('mill-lane-east-hedge', [L.maxX + 0.3, 1.1, span(L.brook.minZ - 0.4, L.wall.z + 0.35)[0]], [0.6, 2.2, span(L.brook.minZ - 0.4, L.wall.z + 0.35)[1]], 'hedge', 'hedge'),
  // the things to be jumped
  solid('mill-log', [L.centerX, L.log.height / 2, span(L.log.minZ, L.log.maxZ)[0]], [L.maxX - L.minX, L.log.height, span(L.log.minZ, L.log.maxZ)[1]], 'mill-log', 'timber'),
  solid('mill-bales', [L.centerX, L.bales.height / 2, span(L.bales.minZ, L.bales.maxZ)[0]], [L.maxX - L.minX, L.bales.height, span(L.bales.minZ, L.bales.maxZ)[1]], 'mill-bales', 'thatch'),
  solid('mill-wain', [span(L.wain.minX, L.wain.maxX)[0], L.wain.height / 2, span(L.wain.minZ, L.wain.bodyMaxZ)[0]],
    [span(L.wain.minX, L.wain.maxX)[1], L.wain.height, span(L.wain.minZ, L.wain.bodyMaxZ)[1]], 'mill-wain', 'timber'),
  solid('mill-fence', [L.centerX, L.fence.height / 2, span(L.fence.minZ, L.fence.maxZ)[0]], [L.maxX - L.minX, L.fence.height, span(L.fence.minZ, L.fence.maxZ)[1]], 'mill-fence', 'timber'),
  // the brook's banks, below the field: a body in the brook stays in it (but for the ford, which comes up the near bank)
  solid('mill-bank-north', [span(L.minX, L.ford.minX)[0], L.brook.bed / 2 - 0.1, L.brook.maxZ + 0.2], [span(L.minX, L.ford.minX)[1], -L.brook.bed + 0.2, 0.4], 'mill-bank', 'earth'),
  solid('mill-bank-south', [L.centerX, L.brook.bed / 2 - 0.1, L.brook.minZ - 0.2], [L.maxX - L.minX + 0.8, -L.brook.bed + 0.2, 0.4], 'mill-bank', 'earth'),
  solid('mill-bank-west', [L.minX - 0.2, L.brook.bed / 2 - 0.1, span(L.brook.minZ, L.brook.maxZ)[0]], [0.4, -L.brook.bed + 0.2, span(L.brook.minZ, L.brook.maxZ)[1]], 'mill-bank', 'earth'),
  solid('mill-bank-east', [L.maxX + 0.2, L.brook.bed / 2 - 0.1, span(L.brook.minZ, L.brook.maxZ)[0]], [0.4, -L.brook.bed + 0.2, span(L.brook.minZ, L.brook.maxZ)[1]], 'mill-bank', 'earth'),
]);

// The ravine's two rock faces (drawn from 0.4 m under each bank down to the stream, leaning 2 m in) are walls in the
// world as well, in three courses that follow the lean: a body that falls short of a bank goes down its face, as it
// looks to, and never in under the far pasture (where it once fell to the abyss outside the ravine, a fall the
// bridge's retry never counted). Each top sits 0.65 under its bank, so a body only just short still steps up onto it.
// Never drawn or scattered round (kind 'ravine-face'): the renderer's own rock is their look.
const RAVINE_FACES = (() => {
  const { minZ, maxZ } = GREENER_ROUTE.bridge.ravineBounds;
  const lean = (y) => 2 * (-0.4 - y) / 12.1, depth = 4;
  const courses = [[-0.65, -4.5], [-4.5, -8.5], [-8.5, -13]];
  return courses.flatMap(([top, bottom], k) => [['far', minZ, -1], ['near', maxZ, 1]].map(([side, rim, out]) => {
    const face = rim - out * lean(top);
    return solid(`ravine-face-${side}-${k}`, [7.5, (top + bottom) / 2, face + out * depth / 2], [185, top - bottom, depth], 'ravine-face');
  }));
})();

// What carries the bridge's north ramp, drawn as a solid stone wedge: stepped footings, solid as it looks, so a body
// walking along the bank into its high side meets a wall instead of walking in under the slope (there is no ground
// there: it fell to the abyss). Each step stops short of the slope by what a body's width gains along it, so nothing
// touches a knight on the ramp (as High Grounds' rampFooting). Never drawn: the ramp's own sides are their look.
function rampFootings(id, r, bottom) {
  const grade = Math.abs(r.endY - r.startY) / (r.maxZ - r.minZ);
  const height = (z) => r.startY + (r.endY - r.startY) * (z - r.minZ) / (r.maxZ - r.minZ);
  return Array.from({ length: r.maxZ - r.minZ }, (_, i) => {
    const z1 = r.maxZ - i, z0 = z1 - 1, top = Math.min(height(z0), height(z1)) - grade * 0.45 - 0.05;
    return top - bottom < 0.05 ? null : solid(`${id}-footing-${i}`, [(r.minX + r.maxX) / 2, (top + bottom) / 2, (z0 + z1) / 2], [r.maxX - r.minX, top - bottom, 1], 'ramp-footing');
  }).filter(Boolean);
}
const RAMP_FOOTINGS = rampFootings('bridge-north-ramp', { minX: 26, maxX: 38, minZ: -653, maxZ: -641, startY: 2, endY: 0 }, -12.5); // (bridge-north-ramp, above)

// The steading's buildings: solid from the ground to 0.65 under each roof (a body only just short of one still steps up
// onto it), the yard wall running to the gatehouse from both sides, and what carries its two ramps. The renderer draws
// them itself (kind 'steading-…').
const STEADING_SOLIDS = Object.freeze([
  ...STEADING.pads.map(item => solid(`steading-${item.id}`, [(item.minX + item.maxX) / 2, (item.y - 0.65) / 2, (item.minZ + item.maxZ) / 2],
    [item.maxX - item.minX, item.y - 0.65, item.maxZ - item.minZ], `steading-${item.id}`, item.id.startsWith('bales') ? 'thatch' : 'timber')),
  ...[['west', STEADING.wall.gapMaxX, -14], ['east', 0, 99.4]].map(([side, x0, x1]) => solid(`steading-wall-${side}`,
    [(x0 + x1) / 2, STEADING.wall.height / 2, STEADING.wall.z], [x1 - x0, STEADING.wall.height, STEADING.wall.thickness])),
  ...STEADING.ramps.flatMap(ramp => rampFootings(ramp.id, ramp, 0)),
]);

const SOLIDS = Object.freeze([
  // (the western hedgerow is broken once, for the exit's field gate)
  solid('west-hedgerow', [-85, 1.1, -559.4], [1.2, 2.2, 1131.2], 'hedge', 'hedge'),
  solid('west-hedgerow-north', [-85, 1.1, 129.4], [1.2, 2.2, 231.2], 'hedge', 'hedge'),
  solid('east-hedgerow', [100, 1.1, -440], [1.2, 2.2, 1370], 'hedge', 'hedge'),
  solid('north-hedgerow', [7.5, 1.1, 245], [185, 2.2, 1.2], 'hedge', 'hedge'),
  solid('south-field-wall', [7.5, 1, -1125], [185, 2, 0.8]),
  // Old field boundaries on the ravine rim. Every opening is a real bridge approach; the broken span itself
  // has no lip or invisible collision across its lane. Walking into the missing span is an actual fall.
  ...[-660.8, -679.2].flatMap((z, side) => [
    solid(`ravine-${side}-west`, [-78.5, 0.85, z], [13, 1.7, 0.5]),
    solid(`ravine-${side}-middle`, [-19, 0.85, z], [90, 1.7, 0.5]),
    solid(`ravine-${side}-east`, [69, 0.85, z], [62, 1.7, 0.5]),
  ]),
  ...RAVINE_FACES,
  ...RAMP_FOOTINGS,
  // The elevated north deck ends in a real drop. Both parapets stay beside the lane.
  solid('bridge-north-footing', [32, -5.455, -658], [12, 14.09, 10], 'bridge-footing'),
  solid('bridge-north-west-parapet', [26.3, 2.55, -658], [0.6, 1.1, 10], 'parapet'),
  solid('bridge-north-east-parapet', [37.7, 2.55, -658], [0.6, 1.1, 10], 'parapet'),
  solid('bridge-south-west-parapet', [26.3, 0.55, -677.25], [0.6, 1.1, 3.5], 'parapet'),
  solid('bridge-south-east-parapet', [37.7, 0.55, -677.25], [0.6, 1.1, 3.5], 'parapet'),
  solid('footbridge-west-parapet', [-71.7, 0.65, -670], [0.6, 1.3, 18], 'parapet'),
  solid('footbridge-east-parapet', [-64.3, 0.65, -670], [0.6, 1.3, 18], 'parapet'),
  // Field boundaries frame useful open lanes, an orchard and the remains of a farm courtyard.
  ...OPENING_BARRIERS,
  ...OPENING_GATEPOSTS,
  ...SINKING_BANKS,
  ...TREAD_MILL_SOLIDS,
  solid('meeting-waystone', [11, 1.15, -23], [1.4, 2.3, 1.1], 'waystone'),
  solid('escape-east-hedge', [80, 1.1, -74], [1.1, 2.2, 44], 'hedge', 'hedge'),
  solid('orchard-stile', [55, 0.4, -230], [20, 0.8, 0.7]),
  solid('stile-west-post', [44.4, 1, -230], [1.2, 2, 1.2]),
  solid('stile-east-post', [65.6, 1, -230], [1.2, 2, 1.2]),
  solid('stile-west-hedge', [37, 1.1, -230], [13.6, 2.2, 1.1], 'hedge', 'hedge'),
  solid('stile-east-hedge', [78, 1.1, -230], [23.6, 2.2, 1.1], 'hedge', 'hedge'),
  solid('fireball-west-field-wall', [-72, 0.85, -166], [0.7, 1.7, 52]),
  solid('fireball-field-wall', [58, 0.85, -159], [30, 1.7, 0.7]),
  solid('orchard-west-hedge', [-78, 1.1, -246], [1.1, 2.2, 82], 'hedge', 'hedge'),
  solid('orchard-south-wall', [-55, 0.85, -287], [46, 1.7, 0.7]),
  solid('granary-west-remnant', [56, 1.2, -318], [0.8, 2.4, 26]),
  solid('granary-east-remnant', [80, 1.2, -318], [0.8, 2.4, 26]),
  solid('granary-south-remnant', [68, 1.2, -331], [24, 2.4, 0.8]),
  solid('granary-front-west-remnant', [59, 0.65, -305], [6, 1.3, 0.8]),
  solid('granary-front-east-remnant', [77, 0.65, -305], [6, 1.3, 0.8]),
  solid('sheepfold-west-wall', [-43, 0.85, -481], [0.7, 1.7, 28]),
  solid('sheepfold-south-wall', [-27, 0.85, -495], [32, 1.7, 0.7]),
  solid('sheepfold-east-remnant', [-11, 0.6, -487], [0.7, 1.2, 16]),
  solid('sheepfold-gate-west', [-36, 0.55, -467], [14, 1.1, 0.7]),
  solid('sheepfold-gate-east', [-15, 0.55, -467], [8, 1.1, 0.7]),
  solid('far-field-wall', [-53, 0.85, -332], [28, 1.7, 0.7]),
  ...MILL_LANE_SOLIDS,
  ...STEADING_SOLIDS,
  solid('counterfire-west-hedge', [-56, 1.1, -859], [1.1, 2.2, 84], 'hedge', 'hedge'),
  solid('counterfire-east-wall', [60, 0.85, -853], [0.7, 1.7, 66]),
  solid('complaint-field-wall', [-30, 0.85, -940], [36, 1.7, 0.7]),
  solid('complaint-lane-west-hedge', [-40, 1.1, -991], [1.1, 2.2, 70], 'hedge', 'hedge'),
  solid('complaint-lane-east-hedge', [76, 1.1, -992], [1.1, 2.2, 62], 'hedge', 'hedge'),
  solid('final-waystone', [66, 2.25, -1053], [2.3, 4.5, 1.7], 'waystone'),
  // TATTLE ON YOU has ordinary walls and a genuinely open six metre entrance. Its sign and roof sit above
  // standing height. Rival can reach the doorway on his feet, then choose to turn four metres before it.
  solid('complaint-west-wing', [28, 3.9, -1080], [10, 7.8, 6], 'complaint-wing', 'plaster'),
  solid('complaint-east-wing', [44, 3.9, -1080], [10, 7.8, 6], 'complaint-wing', 'plaster'),
  solid('complaint-lintel', [36, 7, -1080], [6, 2.2, 6], 'complaint-lintel', 'timber'),
  solid('complaint-roof', [36, 8.8, -1083.5], [28, 1.4, 16], 'complaint-roof', 'timber'),
  solid('complaint-rear-wall', [36, 3.5, -1091], [26, 7, 0.8], 'complaint-rear', 'plaster'),
  // the office behind the facade: a small room, closed at both sides, roofed, entered through the doorway
  solid('complaint-room-west', [23.4, 3.5, -1087], [0.8, 7, 8.8], 'complaint-room', 'plaster'),
  solid('complaint-room-east', [48.6, 3.5, -1087], [0.8, 7, 8.8], 'complaint-room', 'plaster'),
  solid('complaint-room-roof', [36, 7.25, -1087.4], [26, 0.5, 8.6], 'complaint-ceiling', 'timber'),
  solid('complaint-counter', [36, 0.55, -1088.2], [7, 1.1, 1.1], 'complaint-counter', 'timber'),
  solid('complaint-bench-west', [27.5, 0.25, -1085.2], [4.4, 0.5, 1], 'complaint-bench', 'timber'),
  solid('complaint-bench-east', [44.5, 0.25, -1085.2], [4.4, 0.5, 1], 'complaint-bench', 'timber'),
  solid('complaint-shelf', [36, 1.4, -1090.3], [9, 2.8, 0.6], 'complaint-shelf', 'timber'),
  solid('complaint-desk', [45.4, 0.39, -1089.1], [2.4, 0.78, 1.1], 'complaint-desk', 'timber'),
  // two boards beside the road up to it, and a bin against its front wall: all clear of where the final fight is had
  solid('complaint-wayside-west', [25.6, 1.45, -1041], [4.4, 2.9, 0.35], 'complaint-wayside', 'timber'),
  solid('complaint-wayside-east', [44.4, 1.45, -1022], [4.4, 2.9, 0.35], 'complaint-wayside', 'timber'),
  solid('complaint-bin', [43.56, 0.5, -1076.5], [0.9, 1, 0.9], 'complaint-bin', 'timber'),
  // Behind the TATTLE ON YOU office: a tiny dilapidated Friendship Recovery Clinic shack (easter egg).
  solid('clinic-shack-west', [33.1, 1.5, -1108], [0.4, 3.0, 4.6], 'clinic-shack', 'timber'),
  solid('clinic-shack-east', [38.9, 1.5, -1108], [0.4, 3.0, 4.6], 'clinic-shack', 'timber'),
  solid('clinic-shack-rear', [36, 1.5, -1110.2], [6.2, 3.0, 0.4], 'clinic-shack', 'timber'),
  solid('clinic-shack-roof', [36, 3.15, -1108], [6.8, 0.35, 5.2], 'clinic-shack', 'timber'),
  // the way out, closed: a tall field gate in the western hedgerow's one gap, its posts, and the arch carrying its sign
  solid('exit-gate', [-85, 0.85, 10], [0.35, 1.7, 6.7], 'exit-gate', 'timber'),
  solid('exit-post-north', [-85, 4.3, 6.2], [0.95, 8.6, 0.95], 'exit-post', 'timber'),
  solid('exit-post-south', [-85, 4.3, 13.8], [0.95, 8.6, 0.95], 'exit-post', 'timber'),
  // the board beyond the sheepfold's wall, clear of the leap and of the way on to the mill lane
  solid('dead-end-board', [9.8, 1.6, -528], [4.6, 3.2, 0.3], 'dead-end-board', 'timber'),
  solid('complaint-sign', DESTINATION.sign.center, [DESTINATION.sign.width, DESTINATION.sign.height, 0.22], 'complaint-sign', 'timber'),
  ...GREENER_FARM_SOLIDS,
  ...GREENER_TREES.map((tree) => solid(tree.id, [tree.x, 1.05 * tree.scale, tree.z], [0.52 * tree.scale, 2.1 * tree.scale, 0.52 * tree.scale], 'tree', 'timber')),
]);

// The broad fields use a sparse lattice of ordinary, ground checked navigation nodes. Only the intact western
// crossing joins the two banks for a bot that cannot Jump or Dash. The authored Rival route uses GREENER_ROUTE.
function navigationHeight(x, z) {
  let y = null;
  for (const item of FLOORS) {
    if (Math.abs(x - item.center[0]) <= item.size[0] / 2 && Math.abs(z - item.center[2]) <= item.size[2] / 2) y = Math.max(y ?? -Infinity, item.y);
  }
  for (const item of RAMPS) {
    if (x < item.minX || x > item.maxX || z < item.minZ || z > item.maxZ) continue;
    const t = (z - item.minZ) / (item.maxZ - item.minZ);
    y = Math.max(y ?? -Infinity, item.startY + (item.endY - item.startY) * t);
  }
  return y;
}

const NODES = [];
for (let z = 232; z > GREENER_ROUTE.bounds.minZ + 5; z -= 16) {
  if (z > OPENING.hedgeZ) continue; // (shut off from the rest, behind where one begins)
  if (z < GREENER_ROUTE.bridge.ravineBounds.maxZ + 2 && z > GREENER_ROUTE.bridge.ravineBounds.minZ - 2) continue;
  for (const x of [-68, -52, -36, -20, -4, 12, 28, 44, 60, 76, 92]) {
    const y = navigationHeight(x, z);
    if (y === null) continue;
    const obstructed = SOLIDS.some((item) => item.center[1] - item.size[1] / 2 < y + 1.8
      && item.center[1] + item.size[1] / 2 > y + 0.01
      && Math.abs(x - item.center[0]) < item.size[0] / 2 + 0.65
      && Math.abs(z - item.center[2]) < item.size[2] / 2 + 0.65);
    const inLane = x > MILL_LANE.minX - 1 && x < MILL_LANE.maxX + 1 && z < MILL_LANE.wall.z + 1 && z > MILL_LANE.brook.minZ - 1;
    if (!obstructed && !inLane && !inSteading(x, z, 1)) NODES.push(point(`field-${x}-${z}`, x, z, 0, y));
  }
}
// the opening's two ways through: on each, and a few metres either side of it
for (const gate of OPENING_PATH.slice(1, -1)) for (const dz of [8, 0, -8]) NODES.push(point(`${gate.id}${dz ? (dz > 0 ? '-north' : '-south') : ''}`, gate.x, gate.z + dz, 0, navigationHeight(gate.x, gate.z + dz)));
NODES.push(point('west-crossing-north', -68, -659), point('west-crossing', -68, -670), point('west-crossing-south', -68, -681));
// the mill wall's open western end: the way round the lane for a body that cannot Jump
NODES.push(point('mill-gap-north', -81.2, MILL_LANE.wall.z + 6), point('mill-gap', -81.2, MILL_LANE.wall.z), point('mill-gap-south', -81.2, MILL_LANE.wall.z - 6));
for (const z of [-640, -647, -653, -658, -662]) NODES.push(point(`north-bridge-${z}`, 32, z, 0, navigationHeight(32, z)));
NODES.push(point('granary-front', 68, -298), point('granary-gate', 68, -305), point('granary-court', 73, -315));
NODES.push(point('fold-gate-north',-27,-463),point('fold-gate',-27,-467),point('fold-lane',-27,-476),point('fold-court',-26,-485));
NODES.push(point('broken-south', 32, -677), point('broken-south-exit', 32, -684));
NODES.push(point('complaint-front', 36, -1068), ENTRANCE, point('complaint-court', 36, -1085));

export const GREENER_PASTURES = Object.freeze({
  id: 'greener-pastures',
  name: 'Greener Pastures',
  tutorialOnly: true,
  zones: Object.freeze([
    Object.freeze({ id: 'opening-vista', name: 'Opening Meadow', center: Object.freeze([0, 0, PLAYER.z]), radius: 35 }),
    Object.freeze({ id: 'meeting-clearing', name: 'Meeting Clearing', center: Object.freeze([0, 0, -15]), radius: 20 }),
    Object.freeze({ id: 'orchard-stile', name: 'Orchard Stile', center: Object.freeze([55, 0, -230]), radius: 24 }),
    Object.freeze({ id: 'fireball-clearing', name: 'Lower Hayfield', center: Object.freeze([-50, 0, -170]), radius: 28 }),
    Object.freeze({ id: 'western-orchard', name: 'Western Orchard', center: Object.freeze([-55, 0, -247]), radius: 32 }),
    Object.freeze({ id: 'granary-remnants', name: 'Old Granary', center: Object.freeze([68, 0, -318]), radius: 22 }),
    Object.freeze({ id: 'old-sheepfold', name: 'Old Sheepfold', center: Object.freeze([-27, 0, -481]), radius: 24 }),
    Object.freeze({ id: 'old-bridge', name: 'Broken Bridge', center: Object.freeze([32, 0, -670]), radius: 16 }),
    Object.freeze({ id: 'counterfire-pasture', name: 'Far Pasture', center: Object.freeze([-12, 0, -830]), radius: 24 }),
    Object.freeze({ id: 'final-clearing', name: 'TATTLE ON YOU', center: Object.freeze([36, 0, -1070]), radius: 18 }),
  ]),
  floors: FLOORS,
  ramps: RAMPS,
  solids: SOLIDS,
  props: Object.freeze([]),
  spawnPoints: Object.freeze([PLAYER, MEETING, point('west-field-spawn', -28, 60), point('east-field-spawn', 48, -44), point('far-field-spawn', -8, -815), point('final-spawn', 36, -1061)]),
  navigation: Object.freeze({ nodes: Object.freeze(NODES), precomputed: GREENER_NAVIGATION }),
  navigationHints: Object.freeze([
    Object.freeze({ id: 'opening-to-meeting', from: Object.freeze([0, 0, PLAYER.z]), to: Object.freeze([0, 0, -15]), kind: 'run' }),
    Object.freeze({ id: 'orchard-stile', from: Object.freeze([55, 0, -226.8]), to: Object.freeze([55, 0, -233.2]), kind: 'jump' }),
    Object.freeze({ id: 'mill-lane', from: Object.freeze([MILL_LANE.centerX, 0, MILL_LANE.entryZ + 1.5]), to: Object.freeze([MILL_LANE.centerX, 0, MILL_LANE.exitZ - 1.8]), kind: 'jumps-and-sprint-jump' }),
    Object.freeze({ id: 'broken-span', from: Object.freeze([32, 2, -662.4]), to: Object.freeze([32, 0, -676.1]), kind: 'jump-and-airborne-dash' }),
    Object.freeze({ id: 'old-crossing', from: Object.freeze([-68, 0, -659]), to: Object.freeze([-68, 0, -681]), kind: 'run' }),
    Object.freeze({ id: 'far-bank-to-final', from: Object.freeze([32, 0, -693]), to: Object.freeze([36, 0, -1070]), kind: 'run' }),
  ]),
  abyssY: -9,
});

// A local tutorial overlay. The canonical world is never mutated by retries.
export const BRIDGE_RETRY = Object.freeze({ metresPerFailure: 1.2, maxFailures: 3 });
export function greenerBridgeRetryFloor(failures = 0) {
  const count = Math.min(BRIDGE_RETRY.maxFailures, Math.max(0, Math.trunc(failures) || 0));
  if (!count) return null;
  const start = GREENER_ROUTE.bridge.gapBounds.minZ;
  return floor('bridge-retry-deck', 26, 38, start, start + count * BRIDGE_RETRY.metresPerFailure, 'stone');
}
/**
 * The pasture as the lesson has it just now: the bridge's retries, how far down the field has let him (metres, to the
 * nearest few centimetres), and whether the mill is still to be wound (its tread turning, its gate down). One object
 * for each such state, however often it is asked for.
 */
const STATES = new Map();
export function greenerPasturesAs({ failures = 0, sunk = 0, millShut = false } = {}) {
  const extension = greenerBridgeRetryFloor(failures), step = Math.round(Math.min(SINKING_FIELD.depth, Math.max(0, sunk || 0)) * 25);
  if (!extension && !step && !millShut) return GREENER_PASTURES;
  const key = `${extension?.size[2] ?? 0}/${step}/${millShut}`;
  let state = STATES.get(key);
  if (!state) {
    const base = GREENER_PASTURES;
    state = Object.freeze({ ...base, navOf: base,
      floors: [...base.floors.map(item => item.id === 'sinking-field' ? sunkenFloor(step / 25) : item), ...(extension ? [extension] : [])],
      ramps: base.ramps.map(item => item.id === 'sinking-slope' ? sunkenSlope(step / 25) : item),
      ...(millShut ? { solids: [...base.solids, MILL_GATE], treads: [TREAD_MILL] } : {}) });
    STATES.set(key, state);
  }
  return state;
}
export const greenerPasturesWithBridgeRetries = (failures = 0) => greenerPasturesAs({ failures });
