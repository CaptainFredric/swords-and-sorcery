// Standby / Travel Tent — authoritative "continuity swap" mechanic.
// Mechanically behaves like a portal link between an Entry tent ("STANDBY, SPELLBLADE" / "ENTER")
// and an Exit tent ("EXIT"). Narratively, there is zero teleport magic: Spellblade A simply walks
// into the dark interior, and coincidentally a completely different Spellblade B walks out of the
// destination tent carrying the exact same items, health, cooldowns, and state.

export const STANDBY_TENT_DARK_BEAT_SEC = 0.22;
export const STANDBY_TENT_COOLDOWN_SEC = 1.5;
// The doorway is a true rectangle a Spellblade (1.8 m tall, 0.9 m across) walks through upright, so the roof has to
// stand higher than `doorHeight` at the doorway's own edges, not only at the ridge.
export const STANDBY_TENT_DIMENSIONS = Object.freeze({
  width: 3.0,   // across doorway
  depth: 3.3,   // from doorway (+localZ) to rear wall (-localZ)
  height: 2.9,  // ridge peak height
  eave: 1.45,   // where the upright side walls meet the roof
  doorWidth: 1.44,
  doorHeight: 2.1,
  wallThickness: 0.16,
  darkness: 0.7, // local z of the black the interior fades into: whoever passes it is out of sight from outside
});

/** Height of the tent's roof canvas at `right` metres from its middle. */
export function standbyTentRoofAt(right) {
  const { width, height, eave } = STANDBY_TENT_DIMENSIONS;
  return height - (height - eave) * Math.min(1, Math.abs(right) / (width * 0.5));
}

// Movement forward in Castleward is (-sin(yaw), -cos(yaw)).
// A tent's `facing` is the world yaw that points straight OUT through its doorway.
export function tentBasis(facing = 0) {
  const fx = -Math.sin(facing);
  const fz = -Math.cos(facing);
  // right vector (perpendicular clockwise in XZ)
  const rx = -fz;
  const rz = fx;
  return { fx, fz, rx, rz };
}

/** Transform local tent coordinates (right, up, outward) into world XYZ. */
export function tentLocalToWorld(tent, localRight, localUp, localOut) {
  const { fx, fz, rx, rz } = tentBasis(tent.facing ?? 0);
  return [
    tent.x + rx * localRight + fx * localOut,
    (tent.y ?? 0) + localUp,
    tent.z + rz * localRight + fz * localOut,
  ];
}

/** Transform world XYZ into local tent coordinates (right, up, outward). */
export function worldToTentLocal(tent, x, y, z) {
  const { fx, fz, rx, rz } = tentBasis(tent.facing ?? 0);
  const dx = x - tent.x;
  const dz = z - tent.z;
  return {
    right: dx * rx + dz * rz,
    up: y - (tent.y ?? 0),
    out: dx * fx + dz * fz,
  };
}

/** Validate signage rules: never allow rejected "STANDOUT, SPELLBLADE" wording. */
export function standbyTentSignage(tent) {
  if (tent.role === 'entry') {
    return Object.freeze({
      header: 'STANDBY, SPELLBLADE',
      door: 'ENTER',
    });
  }
  return Object.freeze({
    header: null,
    door: 'EXIT',
  });
}

// The roof's collision steps down from the ridge, by their edges: two over the doorway's width, three beyond it.
const ROOF_EDGES = Object.freeze([0, 0.36, 0.72, 0.98, 1.24, 1.5]);

/** Return solid collision boxes for the hollow wedge tent, leaving a real open doorway. */
export function standbyTentSolids(tents = []) {
  const out = [];
  const d = STANDBY_TENT_DIMENSIONS;
  const hw = d.width * 0.5;
  const hd = d.depth * 0.5;
  const t = d.wallThickness;
  for (const tent of tents) {
    const facing = tent.facing ?? 0;
    const turned = Math.abs(Math.round(facing / (Math.PI / 2))) % 2 === 1;
    const boxAt = (suffix, lr, lu, lo, w, h, dep) => ({
      id: `standby-tent-${tent.id}-${suffix}`,
      center: tentLocalToWorld(tent, lr, lu, lo),
      size: [turned ? dep : w, h, turned ? w : dep],
      material: 'cloth',
      kind: 'tent-wall',
    });
    const last = ROOF_EDGES.length - 2;
    const step = (i) => standbyTentRoofAt((ROOF_EDGES[i] + ROOF_EDGES[i + 1]) / 2); // the top of the i-th roof step
    const slab = (suffix, lr, y0, y1, lo, w, dep) => out.push(boxAt(suffix, lr, (y0 + y1) / 2, lo, w, y1 - y0, dep));
    // Upright side walls and the closed rear, no taller than the canvas that is drawn there
    slab('left', -hw + t * 0.5, 0, d.eave, 0, t, d.depth);
    slab('right', hw - t * 0.5, 0, d.eave, 0, t, d.depth);
    slab('rear', 0, 0, d.eave, -hd + t * 0.5, d.width, t);
    slab('rear-gable', 0, d.eave, step(1), -hd + t * 0.5, d.doorWidth, t);
    // Front wall either side of the open doorway, and the canvas over it (doorHeight stays clear)
    const jambW = hw - d.doorWidth * 0.5;
    slab('jamb-l', -hw + jambW * 0.5, 0, step(last), hd - t * 0.5, jambW, t);
    slab('jamb-r', hw - jambW * 0.5, 0, step(last), hd - t * 0.5, jambW, t);
    slab('lintel', 0, d.doorHeight, step(1), hd - t * 0.5, d.doorWidth, t);
    // The sloping roof as shallow steps, each within a hand's breadth of the canvas, so arrows, blades and falling
    // bodies meet it where it is seen
    for (let i = 0; i <= last; i++) {
      const inner = ROOF_EDGES[i], w = ROOF_EDGES[i + 1] - inner;
      const overDoor = inner < d.doorWidth * 0.5;
      const top = overDoor ? step(i) : Math.min(step(i) + 0.03, d.doorHeight);
      const bottom = i === last ? d.eave - 0.1 : overDoor ? Math.max(step(i + 1), d.doorHeight) : step(i + 1);
      slab(`roof-l${i}`, -(inner + w / 2), bottom, top, 0, w, d.depth);
      slab(`roof-r${i}`, inner + w / 2, bottom, top, 0, w, d.depth);
    }
  }
  return out;
}

/** The ground each tent covers, doorway mat and all (never solid: it keeps grass and pebbles from growing inside). */
export function standbyTentFootprints(tents = []) {
  const { width, depth } = STANDBY_TENT_DIMENSIONS;
  return tents.map((tent) => {
    const turned = Math.abs(Math.round((tent.facing ?? 0) / (Math.PI / 2))) % 2 === 1;
    return { center: tentLocalToWorld(tent, 0, 0.5, 0.25), size: [turned ? depth + 0.5 : width, 1, turned ? width : depth + 0.5] };
  });
}

/** The pair of Standby / Travel Tents in Castleward (West Village -> Tourney Field). */
export const CASTLEWARD_STANDBY_TENTS = Object.freeze([
  Object.freeze({
    id: 'west-village-entry',
    role: 'entry',
    pairId: 'tourney-exit',
    x: -11.9,
    y: 0,
    z: -4.8,
    // Doorway faces +X (toward Town Green center)
    facing: -Math.PI / 2,
  }),
  Object.freeze({
    id: 'tourney-exit',
    role: 'exit',
    pairId: 'west-village-entry',
    // The Tourney Field's south-west corner, between the straw bales and the field wall: clear of the gateway, the
    // spawns and the menu tour's round (which ran through the prototype's guy ropes).
    x: 8.4,
    y: 0,
    z: -20.23,
    // Doorway faces +X (across the open field)
    facing: -Math.PI / 2,
  }),
]);

function isMounted(player) {
  return Boolean(
    player.operatingRamId ||
    player.operatingBallistaId ||
    player.operatingFightFlightId ||
    player.operatingDragOonId ||
    player.aboardDragOonId ||
    player.operatingMedescisionId ||
    player.inMedescisionCradleId,
  );
}

function insideEntryPocket(tent, player) {
  const local = worldToTentLocal(tent, player.position.x, player.position.y, player.position.z);
  const d = STANDBY_TENT_DIMENSIONS;
  return (
    Math.abs(local.right) <= d.doorWidth * 0.55 &&
    local.up >= -0.4 &&
    local.up <= d.doorHeight + 0.25 &&
    // (wholly behind the interior's darkness, so nobody outside sees them go)
    local.out <= d.darkness - 0.35 &&
    local.out >= -d.depth * 0.55
  );
}

function pickClearExitPosition(room, player, exitTent) {
  const d = STANDBY_TENT_DIMENSIONS;
  const { fx, fz } = tentBasis(exitTent.facing ?? 0);
  // Appear on the EXIT doorway's own mat, between its posts, already walking out: just clear of the canvas over the
  // door, which a third-person view (it sits back from a point over the head) would otherwise look into. Step further
  // forward if another actor occupies the threshold.
  const baseOut = d.depth * 0.5 + 0.25;
  for (let step = 0; step < 5; step++) {
    const out = baseOut + step * 1.1;
    const x = exitTent.x + fx * out;
    const z = exitTent.z + fz * out;
    const y = exitTent.y ?? 0;
    let blocked = false;
    for (const other of room.players?.values?.() ?? []) {
      if (!other || !other.alive || other.id === player.id) continue;
      if (Math.hypot((other.position?.x ?? 0) - x, (other.position?.z ?? 0) - z) < 0.85) {
        blocked = true;
        break;
      }
    }
    if (!blocked) return { x, y, z };
  }
  return { x: exitTent.x + fx * baseOut, y: exitTent.y ?? 0, z: exitTent.z + fz * baseOut };
}

/**
 * Authoritatively step all Standby / Travel Tents for one tick.
 * Preserves every gameplay item/stat/cooldown/score on the emerging Spellblade
 * while narratively portraying a completely different Spellblade walking out of the EXIT tent.
 */
export function stepStandbyTents(room, nowSec, world = room?.world) {
  const tents = world?.standbyTents;
  if (!tents?.length || !room?.players) return [];
  const byId = new Map(tents.map((t) => [t.id, t]));
  const swaps = [];

  for (const player of room.players.values()) {
    if (!player || !player.alive || !player.position || isMounted(player)) {
      if (player?.standbyTentTransition) player.standbyTentTransition = null;
      continue;
    }

    // Complete an active interior darkness beat -> Spellblade B steps out of the EXIT tent.
    const active = player.standbyTentTransition;
    if (active) {
      if (nowSec < active.exitsAt) continue;
      const exitTent = byId.get(active.toId);
      player.standbyTentTransition = null;
      if (!exitTent) continue;

      const exitPos = pickClearExitPosition(room, player, exitTent);
      const { fx, fz } = tentBasis(exitTent.facing ?? 0);
      const outSpeed = Math.max(2.4, Math.min(8.5, active.entrySpeed ?? 3.2));

      // Preserves HP, Guard Stamina, Prowess, cooldowns, spells, sword, buffs, afflictions, team & score!
      player.position.x = exitPos.x;
      player.position.y = exitPos.y;
      player.position.z = exitPos.z;
      player.yaw = exitTent.facing ?? 0;
      player.pitch = 0;
      if (player.velocity) {
        player.velocity.x = fx * outSpeed;
        player.velocity.y = 0;
        player.velocity.z = fz * outSpeed;
      }
      player.standbyTentCooldownUntil = nowSec + STANDBY_TENT_COOLDOWN_SEC;
      player.standbyTentSwapCount = (player.standbyTentSwapCount ?? 0) + 1;

      const ev = {
        type: 'standbyTentSwap',
        playerId: player.id,
        fromTentId: active.fromId,
        toTentId: exitTent.id,
        entryPos: active.entryPos,
        entryFacing: active.entryFacing,
        entryTentPos: active.entryTentPos,
        exitPos: { ...exitPos },
        exitFacing: exitTent.facing ?? 0,
        exitTentPos: { x: exitTent.x, y: exitTent.y ?? 0, z: exitTent.z },
        // Explicitly non-magical: no arcane portal VFX/audio!
        magical: false,
        at: nowSec,
      };
      room.events?.push?.(ev);
      swaps.push(ev);
      continue;
    }

    if ((player.standbyTentCooldownUntil ?? 0) > nowSec) continue;

    // Trigger entry inside any `entry` tent's dark interior pocket.
    for (const tent of tents) {
      if (tent.role !== 'entry') continue;
      const dest = byId.get(tent.pairId);
      if (!dest) continue;
      if (!insideEntryPocket(tent, player)) continue;
      const vx = player.velocity?.x ?? 0;
      const vz = player.velocity?.z ?? 0;
      player.standbyTentTransition = {
        fromId: tent.id,
        toId: dest.id,
        entersAt: nowSec,
        exitsAt: nowSec + STANDBY_TENT_DARK_BEAT_SEC,
        entryPos: { x: player.position.x, y: player.position.y, z: player.position.z },
        entryFacing: tent.facing ?? 0,
        entryTentPos: { x: tent.x, y: tent.y ?? 0, z: tent.z },
        entrySpeed: Math.hypot(vx, vz),
      };
      break;
    }
  }
  return swaps;
}
