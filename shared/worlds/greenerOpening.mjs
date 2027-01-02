// The way from where the tutorial begins to Rival: straight, and about 140 metres, with two things in it that the
// pasture does rather than is. A field of finer grass than the rest lets a Spellblade down (two metres, slowly) once he
// is on it, and has a slope out at its far end; and the lane goes over the top of a tread mill, whose gate beyond is
// wound open by whoever Sprints on it, and who gets nowhere until it is. Both are the lesson's to work
// (client/tutorial/openingGround.mjs): the pasture itself is this with the field level and the gate up.
//
// Pure: where they are, the ground they make, and how fast the tread carries one back. No imports.

const freeze = Object.freeze;

export const OPENING = freeze({ startZ: 125, hedgeZ: 142 });

// (a walk of twenty metres, then the slope: seven, a rise one can run. The far edge is the slope's top.)
export const SINKING_FIELD = freeze({ minX: -7, maxX: 7, minZ: 77, slopeZ: 84, maxZ: 104, depth: 2, wallZ: 92 });

// The wheel's top, showing above the lane: an arc of a seven metre radius, 0.9 m at the crown. holdZ: where it has the
// measure of whoever is running on it, just short of the crown. The gate stands behind it.
export const TREAD_MILL = freeze({
  minX: -3, maxX: 3, centerZ: 55, radius: 7, crown: 0.9, half: 3.43, holdZ: 55.35, gateZ: 50.6, gateHeight: 1.5, postHeight: 4.3,
  rollBack: 1.3, // m/s: how fast it lets down somebody standing on it
});

const millTop = offset => Math.max(0, Math.sqrt(TREAD_MILL.radius ** 2 - offset ** 2) - TREAD_MILL.radius + TREAD_MILL.crown);

/** The ground to run on over the wheel: its arc, in slopes ({ minZ, maxZ, startY, endY } each, startY at minZ). */
export const MILL_SLOPES = freeze([-3.43, -2.4, -1.2, 0, 1.2, 2.4].map((from, i, all) => {
  const to = all[i + 1] ?? 3.43, y = offset => Math.abs(offset) === 3.43 ? 0 : Math.round(millTop(offset) * 100) / 100;
  return freeze({ minZ: TREAD_MILL.centerZ + from, maxZ: TREAD_MILL.centerZ + to, startY: y(from), endY: y(to) });
}));

export const onMill = ({ x, z }) => x > TREAD_MILL.minX - 0.4 && x < TREAD_MILL.maxX + 0.4 && Math.abs(z - TREAD_MILL.centerZ) < TREAD_MILL.half;
export const onField = ({ x, z }) => x > SINKING_FIELD.minX && x < SINKING_FIELD.maxX && z > SINKING_FIELD.minZ && z < SINKING_FIELD.maxZ;

/**
 * How fast a turning tread carries a body at z back the way it came (m/s, toward +z), for how fast it is running on
 * (velocityZ: on is toward -z). All of its own pace at holdZ and less of it before, so it climbs to there and stays;
 * none of its pace and the wheel lets it gently down. A function of nothing else: a browser foretells what the host does.
 */
export function treadCarry(z, velocityZ, tread = TREAD_MILL) {
  const pace = Math.max(0, -velocityZ), near = tread.centerZ + tread.half;
  const share = z >= tread.holdZ ? (near - z) / (near - tread.holdZ) : Math.min(1.6, 1 + (tread.holdZ - z) * 1.5);
  return pace * Math.max(0, share) + tread.rollBack * (1 - Math.min(1, pace / 2.5));
}

/** What a world's treads (the turning ones) do to a body standing on them: metres a second, toward +z. */
export function carriedBack(world, position, velocityZ) {
  for (const tread of world?.treads ?? []) {
    if (position.x > tread.minX - 0.4 && position.x < tread.maxX + 0.4 && Math.abs(position.z - tread.centerZ) < tread.half) return treadCarry(position.z, velocityZ, tread);
  }
  return 0;
}
