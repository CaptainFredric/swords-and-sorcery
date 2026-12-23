import * as THREE from 'three';
import { flutterCloth, setWindWeights } from './wind.mjs';

// Lines of pennants strung overhead: a sagging cord with a three-cornered flag every so often, each stirring from the
// cord down on the world's wind. One mesh however many lines. Cloth over the fight, not in it: nothing collides.

/** lines: [{ from: [x,y,z], to: [x,y,z], sag, colors }]. Returns the mesh; its material sways with `wind`. */
export function bunting(lines, wind, { every = 0.85, size = 0.46 } = {}) {
  const positions = [], colors = [], weights = [], c = new THREE.Color();
  const put = (point, color, weight) => { positions.push(...point); c.set(color); colors.push(c.r, c.g, c.b); weights.push(weight); };
  for (const { from, to, sag = 1, colors: cloth } of lines) {
    const span = Math.hypot(to[0] - from[0], to[2] - from[2]), [ax, az] = [(to[0] - from[0]) / span, (to[2] - from[2]) / span];
    const on = (t) => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t];
    const steps = Math.max(4, Math.round(span / 0.7));
    for (let i = 0; i < steps; i += 1) {
      // (the cord: a thin blade on edge and another flat, so it shows from below and from the side)
      const a = on(i / steps), b = on((i + 1) / steps);
      for (const [dx, dy, dz] of [[0, 0.014, 0], [-az * 0.014, 0, ax * 0.014]]) {
        const p = [[a[0] - dx, a[1] - dy, a[2] - dz], [b[0] - dx, b[1] - dy, b[2] - dz], [b[0] + dx, b[1] + dy, b[2] + dz], [a[0] + dx, a[1] + dy, a[2] + dz]];
        for (const k of [0, 1, 2, 0, 2, 3]) put(p[k], 0x4a3a28, 0);
      }
    }
    const flags = Math.floor(span / every);
    for (let i = 0; i < flags; i += 1) {
      const t = (i + 0.5) / flags, m = on(t), half = (size * 0.42) / span, l = on(t - half), r = on(t + half), color = cloth[i % cloth.length];
      put(l, color, 0); put(r, color, 0); put([m[0], m[1] - size, m[2]], color, 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  setWindWeights(geometry, () => 0);
  geometry.attributes.windWeight.array.set(weights);
  const mesh = new THREE.Mesh(geometry, flutterCloth(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }), wind, { amplitude: 0.16 }));
  mesh.name = 'bunting';
  mesh.castShadow = true;
  return mesh;
}
