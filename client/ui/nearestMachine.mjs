// Which machine a prompt or a MOUNT button is about: the one he is working, or else the nearest that is free. A field
// may hold several of a kind (Edge of Victory's old ballistas), and being asked only by the first of them left the
// others looking like scenery.
export const IS_KIND = Object.freeze({
  ballista: (m) => m.kind === 'ballista' || m.weaponFocus !== undefined,
  ram: (m) => m.kind === 'ram' || m.components?.Fist !== undefined,
  flight: (m) => m.kind === 'flight' || m.rotorHP !== undefined,
});

const free = (m) => Boolean(m) && !m.operatorId && m.mode !== 'DESTROYED' && !m.retired;
const apart = (m, from) => {
  const at = m.position ?? m;
  if (![at?.x, at?.z, from?.x, from?.z].every(Number.isFinite)) return Infinity;
  // (a deck overhead is not beside him: height counts)
  return Math.hypot(at.x - from.x, (at.y ?? 0) - (from.y ?? 0), at.z - from.z);
};

/** opId: the machine he is on, if any; legacy: the snapshot's first of the kind (all there is in a single-machine room). */
export function nearestMachine(local, snapshot, kind, opId, legacy) {
  const machines = snapshot?.machines ?? [];
  if (opId) return machines.find((m) => m?.id === opId) ?? legacy;
  let best = null, nearest = Infinity;
  for (const m of [legacy, ...machines]) {
    if (!free(m) || (m !== legacy && !IS_KIND[kind](m))) continue;
    // (the other side's cannot be boarded: only if there is nothing else to say)
    const away = apart(m, local?.position) + (m.team && local?.team && m.team !== local.team ? 1e6 : 0);
    if (!best || away < nearest) { best = m; nearest = away; }
  }
  return best ?? legacy;
}
