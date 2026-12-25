import { propSolids } from './props.mjs';

// What an Edge of Victory country is laid out with (standingGround.mjs, coldShoulder.mjs): banks and the ways up them,
// broken walls, field walls that let the roads through, houses with a room in them, and at the end of it the lattice
// bots find their way by. A layout says what goes where; everything here is drawn by StandingGroundRenderer as it stands.

export const box = (id, x, y0, z, sx, sy, sz, extra = {}) => ({ id, center: [x, y0 + sy / 2, z], size: [sx, sy, sz], material: 'stone', ...extra });
const floor = (id, x, z, sx, sz, y, material, extra = {}) => ({ id, center: [x, y - 0.15, z], size: [sx, 0.3, sz], y, material, ...extra });

export const WALL = 0.36, DOORWAY = Object.freeze({ width: 1.7, height: 2.3 });
/** Where a dwelling's doorway stands along its face, from the middle. */
export const doorOffset = (d) => (d.kind === 'barn' ? 0 : -d.sx * 0.16);
/** The buildings a knight can walk into, from rows of [id, what it is, x, z, width, depth, doors, roof]: `doors` are the faces with a doorway (a room with two is no trap). */
export const dwellingsFrom = (rows) => Object.freeze(rows.map(([id, kind, x, z, sx, sz, doors, roof]) => Object.freeze({ id, kind, x, z, sx, sz, doors: Object.freeze(doors), roof, walls: kind === 'barn' ? 3.8 : 3 })));

/** `lines`: every road's points, kept clear. `half`: how far the field reaches from its middle. */
export function layoutKit({ half, lines, material = 'grass' }) {
  const ALONG = lines.flatMap((points) => points.slice(1).flatMap(([x, z], i) => {
    const [a, b] = points[i], n = Math.ceil(Math.hypot(x - a, z - b) / 0.7);
    return Array.from({ length: n }, (_, k) => [a + (x - a) * k / n, b + (z - b) * k / n]);
  }));
  const inRoad = (x, z, by) => ALONG.some(([a, b]) => Math.hypot(a - x, b - z) < by);

  const solids = [], floors = [], ramps = [], props = [];
  floors.push(floor('field', 0, 0, half * 2, half * 2, 0, material));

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
  /** Everything set down: the props' own solids added, and the lattice bots find their way by, every point of it clear to stand on. */
  function finish({ ring, dwellings = [], named = [] }) {
    const PROPS = Object.freeze(props.map((p, i) => Object.freeze({ id: `prop-${i}`, ...p })));
    solids.push(...propSolids(PROPS));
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
    const span = Math.ceil(ring / PITCH);
    for (let i = -span; i <= span; i += 1) for (let j = -span; j <= span; j += 1) {
      const x = (i + (j % 2 ? 0.5 : 0)) * PITCH, z = j * PITCH;
      if (Math.hypot(x, z) > ring - 4) continue;
      // (a point with something on it is moved aside rather than given up: a gap in the lattice is a place bots avoid)
      const at = [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]].find(([a, b]) => clear(x + a, z + b, heightAt(x + a, z + b)));
      if (at) node(`field-${i}-${j}`, x + at[0], z + at[1]);
    }
    for (const r of ramps) {
      const cx = (r.minX + r.maxX) / 2, cz = (r.minZ + r.maxZ) / 2, half = (r.axis === 'x' ? r.maxX - r.minX : r.maxZ - r.minZ) / 2;
      for (const t of [-half - 1.6, 0, half + 1.6]) node(`${r.id}${t < 0 ? '-a' : t > 0 ? '-b' : ''}`, cx + (r.axis === 'x' ? t : 0), cz + (r.axis === 'z' ? t : 0));
    }
      for (const [id, x, z] of named) node(id, x, z);
    for (const d of dwellings) {
      const at = d.x + doorOffset(d);
      node(`${d.id}-room`, at, d.z);
      node(`${d.id}-back`, d.x + d.sx * 0.2, d.z + 0.9);
      for (const door of d.doors) { const way = door === '+z' ? 1 : -1; node(`${d.id}-door${door}`, at, d.z + way * (d.sz / 2 - WALL / 2)); node(`${d.id}-out${door}`, at, d.z + way * (d.sz / 2 + 1.8)); }
    }
    return { floors, ramps, solids: Object.freeze(solids.map(Object.freeze)), props: PROPS, nodes: Object.freeze(nodes) };
  }
  return { solids, floors, ramps, props, terrace, wayUp, wall, fence, raise, tree, prop, inRoad, next: () => serial++, finish };
}
