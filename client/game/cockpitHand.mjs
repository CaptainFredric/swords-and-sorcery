// The rider's own left hand as he sees it on a machine's grip: the gauntlet and the wrist end of its vambrace. The rest
// of the forearm comes up beside his eye there, and from inside it is a wall of plate across the view.
import * as THREE from 'three';

const KEEP_FROM = 0.5; // of the forearm, from the elbow (0) to the wrist (1)
const cut = new WeakMap(); // geometry -> the part of it he sees

export function handOnly(mesh) {
  const geometry = mesh.geometry, bones = mesh.skeleton?.bones;
  if (!bones || !geometry.index || !geometry.attributes.skinIndex) return geometry;
  if (cut.has(geometry)) return cut.get(geometry);
  const find = (name) => bones.findIndex((b) => b.name.replace('.', '') === name);
  const hand = find('handL'), forearm = find('forearmL');
  if (hand < 0 || forearm < 0) return geometry;
  const length = bones[hand].position.length(), inverse = mesh.skeleton.boneInverses[forearm];
  const { position } = geometry.attributes, v = new THREE.Vector3(), seen = new Uint8Array(position.count);
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse);
    seen[i] = v.y > length * KEEP_FROM ? 1 : 0;
  }
  const index = [];
  for (let i = 0; i + 2 < geometry.index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => geometry.index.getX(i + k));
    if (seen[a] && seen[b] && seen[c]) index.push(a, b, c);
  }
  const part = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) part.setAttribute(name, attribute);
  part.setIndex(index); part.boundingSphere = geometry.boundingSphere; part.boundingBox = geometry.boundingBox;
  cut.set(geometry, part);
  return part;
}
