// A world's furniture is built of small boxes and cylinders, each a mesh of its own, and each drawn on its own, twice
// where it casts a shadow. What never moves needs no mesh to itself: here every such piece made of one material becomes
// part of one mesh, looking just as it did.
import * as THREE from 'three';
import { layoutOf, mergeParts } from '../game/mergeParts.mjs';

/**
 * Everything a renderer keeps hold of in its own fields (in lists, maps and plain records too), and so may move, hide or
 * recolour later. `owner.group`, the world itself, is not one of them.
 */
export function heldParts(owner) {
  const held = new Set(), seen = new Set([owner]);
  const look = (value, depth) => {
    if (!value || typeof value !== 'object' || seen.has(value) || depth > 4) return;
    seen.add(value);
    if (value.isObject3D) { if (value !== owner.group && value !== owner.scene) held.add(value); return; }
    if (value.isMaterial || value.isTexture || value.isBufferGeometry || ArrayBuffer.isView(value)) return;
    const inside = value instanceof Map || value instanceof Set || Array.isArray(value) ? value.values() : Object.values(value);
    for (const v of inside) look(v, depth + 1);
  };
  for (const value of Object.values(owner)) look(value, 0);
  return held;
}

const own = THREE.Material.prototype.onBeforeCompile;
// (a named mesh is one that somebody may ask for by name; a cloth's shader moves each piece about its own middle)
const joinable = (o) => o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !o.name && o.visible && !o.children.length
  && !Array.isArray(o.material) && o.material.isMeshStandardMaterial && !o.material.transparent && o.material.onBeforeCompile === own
  && !o.customDepthMaterial && o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender
  && !Object.keys(o.geometry.morphAttributes).length && o.matrixWorld.determinant() > 0;

/** Joins the still pieces under `root`, leaving alone everything in `held`. Returns how many meshes fewer there are. */
export function joinStill(root, held = new Set()) {
  root.updateMatrixWorld(true);
  const home = root.matrixWorld.clone().invert();
  const kinds = new Map();
  const visit = (o) => {
    if (o !== root && (held.has(o) || !o.visible)) return;
    if (o !== root && joinable(o)) {
      const key = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, o.layers.mask, o.frustumCulled, layoutOf(o.geometry)].join('|');
      if (!kinds.has(key)) kinds.set(key, []);
      kinds.get(key).push(o);
    }
    for (const child of o.children) visit(child);
  };
  visit(root);
  let saved = 0;
  for (const parts of kinds.values()) {
    if (parts.length < 2) continue;
    const pieces = parts.map((o) => o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(home, o.matrixWorld)));
    const [first] = parts;
    const mesh = new THREE.Mesh(mergeParts(pieces), first.material);
    for (const k of ['castShadow', 'receiveShadow', 'renderOrder', 'frustumCulled']) mesh[k] = first[k];
    mesh.layers.mask = first.layers.mask;
    for (const piece of pieces) piece.dispose();
    for (const o of parts) { o.removeFromParent(); o.geometry.dispose(); }
    root.add(mesh);
    saved += parts.length - 1;
  }
  return saved;
}
