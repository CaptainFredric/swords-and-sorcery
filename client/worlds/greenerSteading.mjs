import { GREENER_ROUTE } from '../../shared/worlds/greenerPastures.mjs';
import { farmPiece } from './kit/farmPieces.mjs';
import { KIT_PALETTE as P, shadeColor } from './kit/facetKit.mjs';

// The farmyard past the broken bridge (GREENER_ROUTE.steading), drawn to be read from a run: what can be stood on is
// pale thatch or boards, and where a roof is left by a Dash its edge is limewashed. Its walls are the solids' own.
const YARD = GREENER_ROUTE.steading;
const LIME = 0xe9e2cc;

export function drawSteading(batch, random) {
  const pads = Object.fromEntries(YARD.pads.map(pad => [pad.id, { ...pad,
    cx: (pad.minX + pad.maxX) / 2, cz: (pad.minZ + pad.maxZ) / 2, sx: pad.maxX - pad.minX, sz: pad.maxZ - pad.minZ }]));
  const box = (builder, o) => batch[builder].block({ chamfer: 0, jitter: 0, rand: random, ...o });

  // the bales, stacked like stairs against the byre: each its own, corded
  for (const pad of [pads['bales-low'], pads['bales-high']]) {
    const across = 6, deep = 3, high = Math.round(pad.y / 0.5), w = pad.sx / across, d = pad.sz / deep, h = pad.y / high;
    for (let i = 0; i < across; i += 1) for (let j = 0; j < deep; j += 1) for (let k = 0; k < high; k += 1) {
      if (k < high - 1 && i > 0 && i < across - 1 && j > 0 && j < deep - 1) continue; // (never seen)
      const cx = pad.minX + w * (i + .5), cz = pad.minZ + d * (j + .5);
      batch.foliage.block({ cx, cy: k * h, cz, sx: w - .05, sy: h - .015, sz: d - .05, color: shadeColor(P.thatch, .88 + random() * .22), rand: random, chamfer: .06, jitter: .02 });
      if (j === deep - 1 || k === high - 1) for (const side of [-1, 1]) box('wood', { cx: cx + side * w * .25, cy: k * h, cz, sx: .045, sy: h + .004, sz: d - .03, color: 0x7d7145 });
    }
  }

  // a farm building with a roof to run on: stone foot, framed plaster, a boarded eave, thatch laid in courses
  const building = (pad, { along = 'z', doors = [], limed = [] }) => {
    const { cx, cz, sx, sz, y, minX, maxX, minZ, maxZ } = pad;
    const eave = y - .34;
    box('stone', { cx, cy: 0, cz, sx, sy: .5, sz, color: P.stoneDark });
    box('stone', { cx, cy: .5, cz, sx: sx - .06, sy: eave - .5, sz: sz - .06, color: P.plaster });
    const post = (x, z, wx, wz) => box('wood', { cx: x, cy: .5, cz: z, sx: wx, sy: eave - .5, sz: wz, color: P.timberDark });
    const countX = Math.max(2, Math.round(sx / 2.6)), countZ = Math.max(2, Math.round(sz / 2.6));
    for (const z of [minZ, maxZ]) {
      for (let i = 0; i <= countX; i += 1) post(minX + .1 + (sx - .2) * i / countX, z, .2, .1);
      box('wood', { cx, cy: eave - .26, cz: z, sx, sy: .18, sz: .1, color: P.timberDark });
    }
    for (const x of [minX, maxX]) {
      for (let i = 0; i <= countZ; i += 1) post(x, minZ + .1 + (sz - .2) * i / countZ, .1, .2);
      box('wood', { cx: x, cy: eave - .26, cz, sx: .1, sy: .18, sz, color: P.timberDark });
    }
    for (const { side, at, width = 1.9, height = Math.min(2, eave - .3) } of doors) {
      const onX = side === 'west' || side === 'east';
      const x = onX ? (side === 'west' ? minX - .04 : maxX + .04) : at, z = onX ? at : (side === 'south' ? minZ - .04 : maxZ + .04);
      box('wood', { cx: x, cy: .02, cz: z, sx: onX ? .1 : width, sy: height, sz: onX ? width : .1, color: P.timber });
      for (const f of [-.25, 0, .25]) box('wood', { cx: onX ? x : x + width * f, cy: .02, cz: onX ? z + width * f : z, sx: onX ? .12 : .03, sy: height, sz: onX ? .03 : .12, color: P.timberDark });
      for (const h of [.35, height - .4]) box('metal', { cx: x, cy: h, cz: z, sx: onX ? .13 : width * .8, sy: .08, sz: onX ? width * .8 : .13, color: P.iron });
    }
    // the roof: its boards under the edge, then the thatch, laid in courses across the way one runs
    const over = .28;
    box('wood', { cx, cy: eave, cz, sx: sx + over, sy: .12, sz: sz + over, color: P.timber, bottom: true });
    const length = along === 'z' ? sz : sx, courses = Math.max(3, Math.round(length / 1.3));
    for (let i = 0; i < courses; i += 1) {
      const step = (length + over * 2) / courses, t = -length / 2 - over + step * (i + .5);
      batch.foliage.block({ cx: along === 'z' ? cx : cx + t, cy: eave + .12, cz: along === 'z' ? cz + t : cz,
        sx: along === 'z' ? sx + over * 2 : step - .02, sy: .22, sz: along === 'z' ? step - .02 : sz + over * 2,
        color: shadeColor(P.thatch, (i % 2 ? .93 : 1.05) + random() * .06), rand: random, chamfer: .03, jitter: 0 });
    }
    // where the roof is left for the next (or come down on): a limewashed board along the edge
    // (its face too, which is what is seen of it from the roof across the way)
    for (const z of limed) {
      const out = Math.sign(z - cz);
      box('wood', { cx, cy: y - .02, cz: (out > 0 ? maxZ : minZ) - out * .22, sx: sx + over * 2, sy: .04, sz: .9, color: LIME });
      box('wood', { cx, cy: eave - .12, cz: (out > 0 ? maxZ : minZ) + out * (over + .02), sx: sx + over * 2 + .06, sy: .49, sz: .07, color: LIME, bottom: true });
    }
  };
  const { byre, barn, loft, gatehouse } = pads;
  building(byre, { doors: [{ side: 'east', at: -720 }, { side: 'east', at: -726.5 }, { side: 'south', at: 32, width: 2.6 }], limed: [byre.minZ + .1] });
  building(barn, { doors: [{ side: 'north', at: 28 }, { side: 'south', at: 31, width: 3 }, { side: 'east', at: -747 }], limed: [barn.maxZ - .1] });
  building(loft, { doors: [{ side: 'north', at: -9 }, { side: 'south', at: -1.8 }], limed: [loft.minZ + .1] });
  building(gatehouse, { doors: [{ side: 'north', at: -10.5, width: 2.4 }, { side: 'south', at: -3, width: 2.4 }], limed: [gatehouse.maxZ - .1] });
  // the hop westward off the barn, and onto the loft: the same white boards, across the way
  for (const [x, pad] of [[barn.minX + .1, barn], [loft.maxX - .1, loft]]) box('wood', { cx: x, cy: pad.y - .018, cz: (pads.wain.minZ + pads.wain.maxZ) / 2, sx: .7, sy: .035, sz: 5.4, color: LIME });

  // the hay wain, its load roped down flat
  const { wain, granary } = pads;
  farmPiece(batch, random, { kind: 'cart', center: [wain.cx, .65, wain.cz], size: [wain.sx - .5, 1.3, wain.sz - .7] });
  for (const z of [wain.minZ - .06, wain.maxZ + .06]) for (const x of [wain.cx - wain.sx * .29, wain.cx + wain.sx * .29]) {
    const out = Math.sign(z - wain.cz), rim = (a, r, dz = 0) => [x + Math.cos(a) * r, .74 + Math.sin(a) * r, z + out * dz];
    for (let i = 0; i < 12; i += 1) {
      const a = i * Math.PI / 6, b = a + Math.PI / 6;
      const face = [rim(a, .54, .1), rim(a, .74, .1), rim(b, .74, .1), rim(b, .54, .1)], edge = [rim(a, .74, .1), rim(a, .74, -.02), rim(b, .74, -.02), rim(b, .74, .1)];
      batch.wood.quad(...(out > 0 ? face : face.reverse()), P.timber);
      batch.wood.quad(...(out > 0 ? edge : edge.reverse()), P.timberDark);
    }
    for (let i = 0; i < 4; i += 1) {
      const a = i * Math.PI / 4, c = Math.cos(a) * .56, d = Math.sin(a) * .56, px = -Math.sin(a) * .045, py = Math.cos(a) * .045;
      const at = (sx, sy) => [x + sx, .74 + sy, z + out * .09], spoke = [at(-c - px, -d - py), at(c - px, d - py), at(c + px, d + py), at(-c + px, -d + py)];
      batch.wood.quad(...(out > 0 ? spoke : spoke.reverse()), P.timber);
    }
    box('metal', { cx: x, cy: .64, cz: z + out * .1, sx: .2, sy: .2, sz: .1, color: P.iron });
  }
  for (let i = 0; i < 4; i += 1) {
    const w = wain.sx / 4;
    batch.foliage.block({ cx: wain.minX + w * (i + .5), cy: 1.3, cz: wain.cz, sx: w - .02, sy: wain.y - 1.3, sz: wain.sz - .1, color: shadeColor(P.thatch, .94 + random() * .16), rand: random, chamfer: .07, jitter: .015 });
  }
  for (const x of [-.32, .32]) box('wood', { cx: wain.cx + wain.sx * x, cy: 1.28, cz: wain.cz, sx: .06, sy: wain.y - 1.26, sz: wain.sz + .04, color: 0x7d7145 });

  // the granary, on its staddle stones (stone mushrooms: no rat climbs one)
  for (const fx of [-.38, 0, .38]) for (const fz of [-.36, .36]) {
    const x = granary.cx + granary.sx * fx, z = granary.cz + granary.sz * fz;
    batch.stone.prism({ cx: x, cy: 0, cz: z, radiusBottom: .3, radiusTop: .2, height: .55, sides: 7, color: P.stone, rand: random });
    batch.stone.prism({ cx: x, cy: .55, cz: z, radiusBottom: .48, radiusTop: .3, height: .2, sides: 8, color: P.stoneLight, rand: random });
  }
  box('stone', { cx: granary.cx, cy: 0, cz: granary.cz, sx: granary.sx * .5, sy: .75, sz: granary.sz * .5, color: 0x2f2c27 });
  box('wood', { cx: granary.cx, cy: .75, cz: granary.cz, sx: granary.sx, sy: granary.y - .75 - .1, sz: granary.sz, color: P.timber, bottom: true });
  for (let i = 0; i <= 8; i += 1) for (const z of [granary.minZ, granary.maxZ]) box('wood', { cx: granary.minX + granary.sx * i / 8, cy: .75, cz: z, sx: .07, sy: granary.y - .85, sz: .08, color: P.timberDark });
  for (let i = 0; i <= 8; i += 1) for (const x of [granary.minX, granary.maxX]) box('wood', { cx: x, cy: .75, cz: granary.minZ + granary.sz * i / 8, sx: .08, sy: granary.y - .85, sz: .07, color: P.timberDark });
  for (let i = 0; i < 7; i += 1) box('wood', { cx: granary.minX - .12 + (granary.sx + .24) * (i + .5) / 7, cy: granary.y - .1, cz: granary.cz, sx: (granary.sx + .24) / 7 - .03, sy: .1, sz: granary.sz + .3, color: shadeColor(P.timber, 1.05 + random() * .15) });

  // the ramps' tall ends: coursed horizontal timber crib planks matching the farm ramps (dark stone sill at base)
  for (const ramp of YARD.ramps) {
    const cx = (ramp.minX + ramp.maxX) / 2, w = ramp.maxX - ramp.minX, h = ramp.endY;
    box('stone', { cx, cy: -.2, cz: ramp.maxZ + .08, sx: w + .04, sy: .42, sz: .18, color: P.stoneDark });
    const rows = Math.max(4, Math.round((h - .22) / .38));
    const rh = (h - .22) / rows;
    for (let r = 0; r < rows; r += 1) {
      box('wood', { cx, cy: .22 + r * rh, cz: ramp.maxZ + .08, sx: w, sy: rh - .02, sz: .16, chamfer: .02, jitter: .006, color: shadeColor(P.timber, .82 + (r % 2) * .12) });
    }
    for (const px of [ramp.minX + .14, ramp.maxX - .14]) box('wood', { cx: px, cy: -.2, cz: ramp.maxZ + .1, sx: .26, sy: h + .22, sz: .22, color: P.timberDark });
  }
}
