import { shadeColor } from './facetKit.mjs';
import { tuft } from './kitTerrain.mjs';

// What grows on old stone: ivy up a wall's face, weeds along its foot and in the paving's joints. Flat to the wall or
// the ground, drawn into the batch it is given, and never solid: a knight walks and cuts straight through it.

const LEAVES = [0x4f6b33, 0x3f5a2b, 0x64803c, 0x587339];

/**
 * Ivy up a wall: (x, y, z) the middle of its foot on the wall's face, `facing` the way that face looks (0 is +z),
 * `width` and `height` how far it has got. A few stems wander up from the foot, leafing as they go, thinner to the top.
 */
export function ivy(batch, rand, { x, y = 0, z, facing = 0, width = 2.4, height = 3, density = 1 }) {
  const [nx, nz] = [Math.sin(facing), Math.cos(facing)], [ax, az] = [nz, -nx];
  const at = (u, v, out) => [x + ax * u + nx * out, y + v, z + az * u + nz * out];
  const stems = Math.max(2, Math.round(width * 1.7));
  for (let s = 0; s < stems; s += 1) {
    const from = ((s + 0.5) / stems - 0.5) * width * 0.6, reach = height * (0.45 + rand() * 0.55), lean = (from / width) * 1.1 + (rand() - 0.5) * 0.5, wander = rand() * 6;
    const u = (v) => from + lean * v * 0.45 + Math.sin(v * 2.1 + wander) * 0.16;
    for (let v = 0; v < reach; v += 0.3) {
      const [u0, u1] = [u(v), u(v + 0.3)];
      batch.foliage.quad(at(u0 - 0.018, v, 0.03), at(u0 + 0.018, v, 0.03), at(u1 + 0.014, v + 0.31, 0.03), at(u1 - 0.014, v + 0.31, 0.03), 0x4a3a28);
    }
    const leaves = Math.round(reach * 26 * density);
    for (let k = 0; k < leaves; k += 1) {
      const t = rand() ** 0.8, v = t * reach, spread = 0.34 * (1 - t * 0.6), size = 0.075 + rand() * 0.075;
      const cu = u(v) + (rand() - 0.5) * 2 * spread, turn = (rand() - 0.5) * 1.6, out = 0.05 + rand() * 0.06;
      const [c, d] = [Math.cos(turn) * size, Math.sin(turn) * size];
      // a leaf: folded along its vein, its tip hanging out from the wall
      const top = at(cu + d * 0.8, v + c * 0.9, out), tip = at(cu - d * 1.2, v - c * 1.2, out + 0.05), left = at(cu - c, v + d * 0.5, out - 0.015), right = at(cu + c, v - d * 0.5, out - 0.015);
      const color = LEAVES[Math.floor(rand() * LEAVES.length)], tone = 0.8 + t * 0.25 + rand() * 0.2;
      batch.foliage.tri(top, left, tip, shadeColor(color, tone));
      batch.foliage.tri(top, tip, right, shadeColor(color, tone * 0.88));
    }
  }
}

/** Weeds along a line on the ground (a wall's foot, a joint in the paving): [x0, z0] to [x1, z1] at height y. */
export function weeds(batch, rand, [x0, z0], [x1, z1], { y = 0, count = 8, spread = 0.12, lush = 0.4 } = {}) {
  for (let i = 0; i < count; i += 1) {
    const t = rand();
    tuft(batch.ground, rand, x0 + (x1 - x0) * t + (rand() - 0.5) * spread, y, z0 + (z1 - z0) * t + (rand() - 0.5) * spread, -lush * rand());
  }
}

