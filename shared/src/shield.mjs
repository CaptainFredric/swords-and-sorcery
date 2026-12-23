// The shields a Spellblade can carry in the spell's place (chosen in the Armory): a rigid thing of its own, not a
// guard with a discount. What lands on it, it takes; what gets round it lands on the knight.
//
// One question decides everything: is the plate in the way? The plate is a flat shape (its real outline) standing where
// the knight holds it, and a blow, a bolt or a blast is stopped by it only along the lines it really crosses. The same
// placement draws it (client/game/shieldView.mjs), so what is seen is what covers.
//
//   heater: on the Sorcery hand. Down, it covers that side and the sword is as ever. Up (Guard), it covers the front,
//           and there is no swinging through it. The dash becomes a bash, the spell's key throws it, and a sprint into a
//           crouch rides it along the ground.
//   pavise: tall and heavy, carried on the back (no sprint). Up, it covers nearly all of the front. The spell's key
//           sets it down as cover for anyone, and takes it up again from close by.
//
// Each has its own health, which never mends: a broken shield is gone until its knight's next life. The gauntlet's key
// Sheathes it (and only it) in Steel. Pure: the server rules with it, the client foresees and draws with it. Tuning.

const DEG = Math.PI / 180;

export const SHIELDS = Object.freeze({
  heater: Object.freeze({
    id: 'heater', health: 100, height: 0.95, depth: 0.12,
    // the outline: half its width at even steps from its foot to its crown (metres; measured off the model)
    outline: Object.freeze([0.03, 0.115, 0.171, 0.215, 0.265, 0.284, 0.313, 0.33, 0.335, 0.341, 0.339, 0.339, 0.12]),
    // where its middle is, in the knight's own frame (metres to his right, up, ahead) and which way its face looks
    // (degrees to his left, and back from upright)
    held: Object.freeze({
      low: Object.freeze({ right: -0.5, up: 1.0, ahead: 0.12, left: 50, back: 4 }),
      raised: Object.freeze({ right: -0.06, up: 1.24, ahead: 0.56, left: 3, back: 6 }),
      bash: Object.freeze({ right: -0.02, up: 1.2, ahead: 0.66, left: 0, back: 2 }),
      // underfoot: its face to the ground
      slide: Object.freeze({ right: 0, up: 0.07, ahead: 0.05, left: 0, back: -88 }),
    }),
  }),
  pavise: Object.freeze({
    id: 'pavise', health: 220, height: 1.5, depth: 0.16,
    outline: Object.freeze([0.42, 0.41, 0.405, 0.4, 0.395, 0.4, 0.4, 0.394, 0.394, 0.4, 0.39, 0.385, 0.25]),
    heavy: true,
    held: Object.freeze({
      low: Object.freeze({ right: 0, up: 1.0, ahead: -0.46, left: 180, back: 4 }),
      raised: Object.freeze({ right: 0, up: 0.86, ahead: 0.62, left: 0, back: 6 }),
      bash: Object.freeze({ right: 0, up: 0.86, ahead: 0.66, left: 0, back: 2 }),
    }),
    // set down: this far ahead, leaning back on its leg; taken up again from within `reach`
    plant: Object.freeze({ ahead: 0.95, up: 0.75, back: 9, reach: 1.9 }),
    // (it is a load: the pace with it up, and no sprint at all)
    raisedPace: 0.55,
  }),
});

/** The dash with a shield on the arm, thrown ahead: a bash (combat.mjs landRam, by these figures). */
export const SHIELD_BASH = Object.freeze({
  damage: 10, shove: 5.2, lift: 0.5, stagger: 30,
  guard: Object.freeze({ stamina: 26, shove: 0.5, stagger: 0.4 }),
  reach: 1.05, vertical: 1.2, setback: 0.7,
  // within this of straight ahead (a dash aside or back is only a dash)
  coneDeg: 65,
  // on a full bar it carries this much further (a shield is no thing to turn a flip with)
  freshCarry: 1.3,
  // Sheathed in Steel, it lands this much harder
  hardened: 1.25,
});

export const SHIELD_THROW = Object.freeze({
  speed: 21, gravity: 5, radius: 0.4,
  damage: 18, stagger: 26, shove: 3.4, lift: 0.8,
  guardStamina: 24,
  again: 0.6,             // after it is back on the arm, before it can be thrown again (seconds)
  pickup: Object.freeze({ across: 1.35, up: 1.7 }),
  recallSec: 20,          // left lying this long, it comes back by itself (it may have landed where nobody can stand)
  // Spells & Chivalry: it goes on from one enemy to the next, for less each time, and home again
  chivalry: Object.freeze({ speed: 26, range: 16, hits: 5, leap: 9, fall: 0.62, home: 27, homeSec: 3, catch: 1.0 }),
});

/** Riding it: begun by crouching out of a sprint; it runs down by itself, a slope keeps it going. */
export const SHIELD_SLIDE = Object.freeze({
  speed: 14, drag: 5.4, ends: 5, most: 17, downhill: 2.1,
  minBlend: 0.5,          // how much of a sprint it takes
  turn: 1.5,              // how fast the look steers it (radians a second)
  again: 0.5,
  damage: 6, shove: 5.5, lift: 2.6, stagger: 22, keeps: 0.85,
});

/**
 * Set down in a siege machine's way, a pavise is a chock: the machine stops dead on it, its running gear fouled for a
 * while after (and on through the pieces, once the pavise gives way). It costs the pavise the crash, and then the grind.
 */
export const SHIELD_CHOCK = Object.freeze({
  near: 0.28,
  crash: Object.freeze({ from: 1.5, each: 7, most: 80, again: 0.8 }),   // by the speed it was met at (m/s)
  grind: 26,                                                            // a second, while it is driven on against it
  fouled: Object.freeze({ sec: 2.6, speed: 0.4, steering: 0.35 }),
});

/** Sheathed in Steel, the plate gives up this much less of itself to a blow. */
export const SHIELD_STEEL = 0.6;
/** In the Practice Yard a broken shield is replaced after this long (elsewhere, only by the next life). */
export const SHIELD_PRACTICE_SEC = 4;

export const isShield = (id) => Object.hasOwn(SHIELDS, id);

/**
 * Whether a knight takes up a spell or a shield found lying about (Edge of Victory). A shield still in one piece is not
 * given up for a spell he happened to walk over; and a bot, which would set a pavise down and forget it, leaves those.
 */
export function wantsFound(player, spell) {
  const { shield } = player;
  if (shield && shield.state !== 'broken' && shield.health > 0 && shield.kind !== spell) return false;
  if (shield && shield.kind === spell) return shield.state === 'broken' || shield.health < SHIELDS[spell].health * 0.6;
  return !(player.actorKind === 'bot' && spell === 'pavise');
}

/** A new shield on the arm. */
export function freshShield(kind) {
  return { kind, health: SHIELDS[kind].health, state: 'held', readyAt: 0, steel: null, body: null };
}

/** The shield in a knight's own hands now, or null (none, thrown, set down, broken, or his hands are a machine's). */
export function shieldInHand(player) {
  const shield = player?.shield;
  if (!shield || shield.state !== 'held' || player.alive === false) return null;
  if (player.operatingBallistaId || player.operatingRamId || player.operatingFightFlightId || player.operatingDragOonId || player.aboardDragOonId
    || player.operatingMedescisionId || player.medescisionPatientOf || player.restlessCarrying?.length) return null;
  return shield;
}

/** How he is holding it: 'low' | 'raised' | 'bash' | 'slide'. */
export function shieldStance(player, nowSec) {
  if (player.slide) return 'slide';
  if (player.dashRam?.bash || (player.dashBash && nowSec < (player.dashUntil ?? -Infinity))) return 'bash';
  // (a swing under way has brought it down out of the sword's road)
  return player.guarding && !player.attackActive && !player.attackSweep ? 'raised' : 'low';
}

/**
 * Where a held shield is, in the knight's own frame: { right, up, ahead, left, back }. Crouched, it comes down with
 * him; up, it follows his look some of the way.
 */
export function shieldHold(kind, stance, { crouched = false, pitch = 0 } = {}) {
  const held = SHIELDS[kind].held;
  const at = held[stance] ?? held.low;
  if (stance === 'slide') return at;
  const lifted = stance === 'raised' ? Math.max(-0.35, Math.min(0.35, pitch)) * 0.55 : 0;
  // (the tall one stands on the ground when he crouches behind it)
  const drop = crouched ? (kind === 'pavise' ? 0.1 : 0.42) : 0;
  return { ...at, up: at.up - drop + lifted * 0.35, back: at.back + lifted / DEG };
}

/**
 * The plate standing in the world: { kind, center, normal (its face, outward), right, up, height, outline, depth }.
 * hold: shieldHold's; position: the knight's feet; yaw: his facing (three.js: ahead at yaw 0 is -z).
 */
export function shieldPlate(kind, hold, position, yaw) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const center = {
    x: position.x + hold.right * cos - hold.ahead * sin,
    y: position.y + hold.up,
    z: position.z - hold.right * sin - hold.ahead * cos,
  };
  return plateFacing(kind, center, yaw + hold.left * DEG, hold.back * DEG);
}

function plateFacing(kind, center, facing, back) {
  const s = SHIELDS[kind];
  const fx = -Math.sin(facing), fz = -Math.cos(facing);
  const cb = Math.cos(back), sb = Math.sin(back);
  return {
    kind, center, height: s.height, outline: s.outline, depth: s.depth,
    // leaning back tips the face up
    normal: { x: fx * cb, y: sb, z: fz * cb },
    up: { x: -fx * sb, y: cb, z: -fz * sb },
    right: { x: Math.cos(facing), y: 0, z: -Math.sin(facing) },
  };
}

/** The plate a knight is behind now, or null. transform: where he stood at the moment asked about. */
export function platePlaced(player, transform, nowSec) {
  const shield = shieldInHand(player);
  if (!shield) return null;
  const stance = shieldStance(player, nowSec);
  return shieldPlate(shield.kind, shieldHold(shield.kind, stance, transform), transform.position, transform.yaw);
}

/** A shield set down: its plate. */
export function plantedPlate(shield) {
  const plant = SHIELDS[shield.kind].plant, at = shield.body.position;
  return plateFacing(shield.kind, { x: at.x, y: at.y + plant.up, z: at.z }, shield.body.yaw, plant.back * DEG);
}
/** Where one is set down for a knight standing at `position` facing `yaw` (across the ground; its height is the ground's). */
export function plantSpot(kind, position, yaw) {
  const ahead = SHIELDS[kind].plant.ahead;
  return { x: position.x - Math.sin(yaw) * ahead, y: position.y, z: position.z - Math.cos(yaw) * ahead };
}
/** A shield set down as a solid thing in the world (feet, blades and bolts all meet it): an oriented box. */
export function plantedSolid(shield, ownerId) {
  const p = plantedPlate(shield);
  const width = 2 * Math.max(...p.outline);
  return {
    id: `shield-${ownerId}`, shieldOf: ownerId, material: 'steel',
    center: [p.center.x, p.center.y, p.center.z], size: [width, p.height, p.depth],
    axes: [[p.right.x, p.right.y, p.right.z], [p.up.x, p.up.y, p.up.z], [p.normal.x, p.normal.y, p.normal.z]],
  };
}

/**
 * `world` with every shield set down (among `players`) standing in it as a solid thing; `keeper` remembers the last
 * one made, so it is one world for as long as none is moved. The host's and the client's own steps both use it.
 */
export function standingShields(keeper, world, players) {
  const base = world?.unshielded ?? world;
  const planted = base ? [...players].filter((p) => p.shield?.state === 'planted' && p.shield.body) : [];
  if (!planted.length) return base;
  const key = planted.map((p) => `${p.id}:${p.shield.body.id}`).join('|');
  if (keeper.shieldWorld?.base !== base || keeper.shieldWorld.key !== key) {
    keeper.shieldWorld = { base, key, world: { ...base, unshielded: base, solids: [...(base.solids ?? []), ...planted.map((p) => plantedSolid(p.shield, p.id))] } };
  }
  // (Edge of Victory's ring moves on under it)
  if (base.edgeBoundary) keeper.shieldWorld.world.edgeBoundary = base.edgeBoundary;
  return keeper.shieldWorld.world;
}

/** Half the plate's width at `v` (metres above its middle), or 0 past its ends. */
export function plateHalfWidth(plate, v) {
  const t = (v / plate.height + 0.5) * (plate.outline.length - 1);
  if (!(t >= 0 && t <= plate.outline.length - 1)) return 0;
  const i = Math.min(plate.outline.length - 2, Math.floor(t));
  return plate.outline[i] + (plate.outline[i + 1] - plate.outline[i]) * (t - i);
}

/**
 * Where the straight way from `from` to `to` crosses the plate: { t (0..1), point }, or null when it goes round it.
 * grow: how thick the thing travelling is (metres).
 */
export function plateCrossed(plate, from, to, grow = 0) {
  if (!plate) return null;
  const n = plate.normal, c = plate.center;
  const a = (from.x - c.x) * n.x + (from.y - c.y) * n.y + (from.z - c.z) * n.z;
  const b = (to.x - c.x) * n.x + (to.y - c.y) * n.y + (to.z - c.z) * n.z;
  if (a * b > 0 || a === b) return null;
  const t = a / (a - b);
  const point = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t };
  const d = { x: point.x - c.x, y: point.y - c.y, z: point.z - c.z };
  const across = Math.abs(d.x * plate.right.x + d.y * plate.right.y + d.z * plate.right.z);
  const v = d.x * plate.up.x + d.y * plate.up.y + d.z * plate.up.z;
  if (Math.abs(v) > plate.height / 2 + grow) return null;
  const half = plate.height / 2;
  return across <= plateHalfWidth(plate, Math.max(-half, Math.min(half, v))) + grow ? { t, point } : null;
}

// a blow is judged by the body itself, not by the generous capsule a blade is swept against
const FLESH = 0.34;
/** The place on a knight's own body nearest a contact found on the outside of his capsule. */
export function bodyPoint(point, position, crown) {
  const dx = point.x - position.x, dz = point.z - position.z, off = Math.hypot(dx, dz);
  const k = off > FLESH ? FLESH / off : 1;
  return { x: position.x + dx * k, y: Math.max(position.y + 0.2, Math.min(position.y + crown - 0.15, point.y)), z: position.z + dz * k };
}

const RISE = [0.12, 0.34, 0.56, 0.76, 0.93], WIDE = [-0.26, 0, 0.26];
/**
 * How much of a body a blast at `point` still reaches past the plates in its way (0: none, 1: all of it): the share of
 * the straight lines from its heart to the body, feet to helm and side to side, that no plate crosses.
 */
export function blastOpen(plates, point, position, crown) {
  if (!plates.length) return 1;
  const dx = position.x - point.x, dz = position.z - point.z, off = Math.hypot(dx, dz) || 1;
  const sx = -dz / off, sz = dx / off;
  let open = 0;
  for (const rise of RISE) for (const wide of WIDE) {
    const to = { x: position.x + sx * wide, y: position.y + crown * rise, z: position.z + sz * wide };
    if (!plates.some((plate) => plateCrossed(plate, point, to, 0.03))) open += 1;
  }
  // (the last sliver of a blast curling round the rim is not felt)
  const share = open / (RISE.length * WIDE.length);
  return share <= 0.14 ? 0 : share;
}

/** How a dash begun now goes with a shield on the arm: { bash, carry }, or null (no shield: the ordinary dash). */
export function shieldDash(player, direction, yaw, fresh) {
  const shield = shieldInHand(player);
  if (!shield) return null;
  const length = Math.hypot(direction?.x ?? 0, direction?.z ?? 0) || 1;
  const along = (-(direction?.x ?? 0) * Math.sin(yaw) - (direction?.z ?? 0) * Math.cos(yaw)) / length;
  const bash = along >= Math.cos(SHIELD_BASH.coneDeg * DEG);
  return { bash, carry: bash && fresh ? SHIELD_BASH.freshCarry : 1 };
}

/** What the shield under `shield.kind` asks of the feet: { noSprint, canSlide, pace }. */
export function shieldGait(player) {
  const shield = shieldInHand(player);
  const heavy = Boolean(shield && SHIELDS[shield.kind].heavy);
  return { noSprint: heavy, canSlide: Boolean(shield && !heavy), pace: heavy && player.guarding ? SHIELDS[shield.kind].raisedPace : 1 };
}
