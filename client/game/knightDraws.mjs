// What a knight costs to draw. The model is some twenty skinned pieces on one skeleton: cloning it gives every piece
// a skeleton of its own (each worked out and sent to the GPU every frame), and most of its pieces are plate of one
// material, drawn one after another. Here a knight keeps one skeleton, and his plate is drawn in one go. The pieces
// themselves stay in the model, unseen, for whatever asks for one by name; split() puts them back in view.

import * as THREE from 'three';
import { layoutOf, mergeParts } from './mergeParts.mjs';

const sameMatrix = (a, b) => a === b || a.elements.every((x, i) => Math.abs(x - b.elements[i]) < 1e-6);
const sameSkeleton = (a, b) => a.bones.length === b.bones.length
  && a.bones.every((bone, i) => bone === b.bones[i])
  && a.boneInverses.every((inverse, i) => sameMatrix(inverse, b.boneInverses[i]));

/** One skeleton for every piece hung on the same bones the same way. Returns how many are left. */
export function shareSkeletons(root) {
  const kept = [];
  root.traverse((object) => {
    if (!object.isSkinnedMesh) return;
    const twin = kept.find((skeleton) => sameSkeleton(skeleton, object.skeleton));
    if (twin) object.skeleton = twin;
    else kept.push(object.skeleton);
  });
  return kept.length;
}

// one joined geometry for each set of pieces, shared by every knight cut from the same model
const joinedGeometries = new Map();

function joinedGeometry(pieces) {
  const key = pieces.map((piece) => piece.geometry.uuid).join(',');
  if (!joinedGeometries.has(key)) joinedGeometries.set(key, mergeParts(pieces.map((piece) => piece.geometry)));
  return joinedGeometries.get(key);
}

/**
 * The visible skinned pieces of one material on one skeleton, drawn as one. Call once the materials are settled (what is
 * joined keeps the material its pieces had, so a change to that material is a change to all of it). Returns
 * { split(), joined }: split() shows the pieces themselves again, for good, once something must hide one of them.
 */
export function joinPlates(root) {
  const groups = new Map();
  root.traverse((object) => {
    if (!object.isSkinnedMesh || !object.visible || Array.isArray(object.material) || object.children.length
      || object.morphTargetInfluences || !object.parent) return;
    const key = [object.material.uuid, object.skeleton.uuid, object.parent.uuid, layoutOf(object.geometry)].join('/');
    groups.set(key, [...(groups.get(key) ?? []), object]);
  });
  const joined = [];
  const hidden = [];
  for (const pieces of groups.values()) {
    if (pieces.length < 2 || pieces.some((piece) => !sameMatrix(piece.bindMatrix, pieces[0].bindMatrix))) continue;
    const geometry = joinedGeometry(pieces);
    if (!geometry) continue;
    const [first] = pieces;
    const mesh = new THREE.SkinnedMesh(geometry, first.material);
    mesh.name = 'JoinedPlate';
    mesh.bindMode = first.bindMode;
    mesh.bind(first.skeleton, first.bindMatrix);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.renderOrder = first.renderOrder;
    first.parent.add(mesh);
    joined.push(mesh);
    for (const piece of pieces) { piece.visible = false; hidden.push(piece); }
  }
  let whole = true;
  return {
    joined,
    split() {
      if (!whole) return;
      whole = false;
      for (const mesh of joined) mesh.removeFromParent();
      for (const piece of hidden) piece.visible = true;
    },
  };
}
