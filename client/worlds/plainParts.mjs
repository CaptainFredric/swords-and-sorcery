// A part made of several plain materials (brass, iron, steel: a colour, a metalness, a roughness and nothing else)
// comes out of the loader as one mesh for each, drawn one after another. Here such a part becomes one mesh: each
// vertex carries its own material's colour and surface, so it looks as it did and is drawn once.

import * as THREE from 'three';
import { layoutOf, mergeParts } from '../game/mergeParts.mjs';

const MAPS = ['map', 'metalnessMap', 'roughnessMap', 'normalMap', 'emissiveMap', 'aoMap', 'alphaMap', 'bumpMap', 'lightMap'];
const plain = (m) => Boolean(m?.isMeshStandardMaterial) && !m.vertexColors && !m.transparent && !(m.emissive?.getHex() && m.emissiveIntensity)
  && !MAPS.some((name) => m[name]);
const still = (o) => o.position.lengthSq() < 1e-12 && Math.abs(Math.abs(o.quaternion.w) - 1) < 1e-9 && o.scale.distanceToSquared(new THREE.Vector3(1, 1, 1)) < 1e-12;

function dressed(geometry, material) {
  const own = geometry.clone();
  const n = own.attributes.position.count;
  const colour = new Float32Array(n * 3);
  const surface = new Float32Array(n * 2);
  for (let i = 0; i < n; i += 1) {
    colour.set([material.color.r, material.color.g, material.color.b], i * 3);
    surface.set([material.metalness, material.roughness], i * 2);
  }
  own.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  own.setAttribute('aSurface', new THREE.BufferAttribute(surface, 2));
  return own;
}

/**
 * Every part under `root` whose plain materials were split into meshes, as one mesh of each kind (`kindOf(material)`:
 * materials the caller goes on to treat differently are kept apart). `take(material, name)` makes the shared material.
 * Returns how many meshes were saved. The joined mesh keeps the first one's name.
 */
export function joinPlainParts(root, { kindOf = () => 'plain' } = {}) {
  const parents = [];
  root.traverse((object) => { if (object.children.length > 1) parents.push(object); });
  const materials = new Map();
  let saved = 0;
  for (const parent of parents) {
    const groups = new Map();
    for (const child of parent.children) {
      if (!child.isMesh || child.isSkinnedMesh || !child.visible || child.children.length || Array.isArray(child.material)
        || !plain(child.material) || !still(child)) continue;
      // (only what the loader split from one authored part: "Index_1_Mesh", "Index_1_Mesh_1", …)
      const key = [child.name.replace(/_\d+$/, ''), kindOf(child.material), child.material.side, child.material.flatShading, layoutOf(child.geometry)].join('|');
      groups.set(key, [...(groups.get(key) ?? []), child]);
    }
    for (const pieces of groups.values()) {
      if (pieces.length < 2) continue;
      const parts = pieces.map((piece) => dressed(piece.geometry, piece.material));
      const geometry = mergeParts(parts);
      for (const part of parts) part.dispose();
      if (!geometry) continue;
      const [first] = pieces;
      const kind = `${kindOf(first.material)}|${first.material.side}|${first.material.flatShading}`;
      if (!materials.has(kind)) {
        const material = first.material.clone();
        material.color.setRGB(1, 1, 1);
        material.metalness = 1;
        material.roughness = 1;
        material.vertexColors = true;
        material.userData = { ...material.userData, surfaceByVertex: true };
        materials.set(kind, material);
      }
      for (const piece of pieces) { piece.removeFromParent(); piece.geometry.dispose(); }
      const mesh = new THREE.Mesh(geometry, materials.get(kind));
      mesh.name = first.name;
      parent.add(mesh);
      saved += pieces.length - 1;
    }
  }
  return saved;
}

/** Reads each vertex's own metalness and roughness in a material's shader (call from its onBeforeCompile). */
export function surfaceByVertex(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 aSurface;\nvarying vec2 vSurface;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = aSurface;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vSurface;')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vSurface.y;')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vSurface.x;');
}
