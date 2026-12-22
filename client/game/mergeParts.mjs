// Several geometries laid end to end as one (three's mergeGeometries, for the plain case, without another file to
// download). They must hold the same attributes, stored alike: layoutOf() says so.
import * as THREE from 'three';

export const layoutOf = (geometry) => `${geometry.index ? 'indexed' : 'plain'}|${Object.entries(geometry.attributes)
  .map(([name, a]) => `${name}:${a.itemSize}:${a.array.constructor.name}:${Boolean(a.normalized)}`).sort().join('|')}`;

export function mergeParts(geometries) {
  if (geometries.length < 2 || geometries.some((g) => layoutOf(g) !== layoutOf(geometries[0]))) return null;
  const merged = new THREE.BufferGeometry();
  for (const [name, first] of Object.entries(geometries[0].attributes)) {
    const size = first.itemSize;
    const total = geometries.reduce((n, g) => n + g.attributes[name].count, 0);
    const array = new first.array.constructor(total * size);
    let at = 0;
    for (const { attributes: { [name]: from } } of geometries) {
      if (from.isInterleavedBufferAttribute) {
        const { array: source, stride } = from.data;
        for (let i = 0; i < from.count; i += 1) for (let k = 0; k < size; k += 1) array[at + i * size + k] = source[i * stride + from.offset + k];
      } else array.set(from.array.subarray(0, from.count * size), at);
      at += from.count * size;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(array, size, Boolean(first.normalized)));
  }
  if (geometries[0].index) {
    const vertices = geometries.reduce((n, g) => n + g.attributes.position.count, 0);
    const index = new (vertices > 65535 ? Uint32Array : Uint16Array)(geometries.reduce((n, g) => n + g.index.count, 0));
    let at = 0;
    let base = 0;
    for (const g of geometries) {
      for (let i = 0; i < g.index.count; i += 1) index[at + i] = g.index.getX(i) + base;
      at += g.index.count;
      base += g.attributes.position.count;
    }
    merged.setIndex(new THREE.BufferAttribute(index, 1));
  }
  return merged;
}
