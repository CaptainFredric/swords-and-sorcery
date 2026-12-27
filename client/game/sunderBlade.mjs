import * as THREE from 'three';
import { LOOSE_BONE } from './looseSword.mjs';
import { SHIVER, hangSunderHeft, heavySteel } from './sunderHeft.mjs';

// The sword while Sunder All That Rusts is active: far too heavy for its size, dark, and humming with it
// (sunderHeft.mjs). Only that knight's sword: its meshes wear a copy of the steel with the weight in it (the finished
// steel is one material shared by every sword) while it lasts, and the shared steel again after.

export function createSunderBlade(root) {
  const meshes = [], bone = root?.getObjectByName?.(LOOSE_BONE) ?? null, shape = bone?.userData.sword;
  root?.traverse?.((object) => { if (object.isMesh && /^HeroSword/i.test(object.name)) meshes.push(object); });
  const originals = new Map();   // mesh -> its material(s)
  const heavy = new Map();       // an original material -> its heavy copy
  const uniforms = { uHeft: { value: 0 }, uShiver: { value: 0 }, uShiverAt: { value: 0 } };
  let on = false, worn = false, heft = null;
  const weigh = (material, mesh) => {
    if (!material?.isMeshStandardMaterial || !shape) return material;
    if (!heavy.has(material)) {
      const copy = material.clone();
      // (Material.clone() JSON-serializes userData, turning any cloned THREE.Color restEmissive into 0)
      copy.userData = { ...copy.userData, restEmissive: copy.emissive.clone(), preserveEmissive: true };
      const matrix = new THREE.Matrix4().copy(mesh.skeleton?.boneInverses?.[0] ?? new THREE.Matrix4()).multiply(mesh.bindMatrix ?? new THREE.Matrix4());
      heavy.set(material, heavySteel(copy, { matrix, ...shape }, uniforms));
    }
    return heavy.get(material);
  };
  const wear = () => { for (const mesh of meshes) { originals.set(mesh, mesh.material); mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => weigh(m, mesh)) : weigh(mesh.material, mesh); } worn = true; };
  const shed = () => { for (const [mesh, material] of originals) mesh.material = material; originals.clear(); worn = false; };
  return {
    /** Weigh the blade down (or let it go light again), at `timeSec`. */
    set(active, timeSec = 0, { immediate = false } = {}) {
      on = Boolean(active);
      if (!on && immediate) {
        heft?.reset?.();
        if (worn) shed();
        uniforms.uHeft.value = 0;
        uniforms.uShiver.value = 0;
        return;
      }
      if (on) heft ??= hangSunderHeft(bone);
      heft?.update(on, timeSec);
      const share = heft?.heft ?? 0;
      if (share > 0.004 && !worn) wear(); else if (share <= 0.004 && worn && !on) shed();
      uniforms.uHeft.value = share; uniforms.uShiver.value = (heft?.shiver ?? 0) * share; uniforms.uShiverAt.value = (timeSec * SHIVER.rate) % (Math.PI * 2);
    },
    /** A blow landed: it rings with it. */
    kick(force = 1) { heft?.kick(force); },
    /** How hard it is shivering in the hand (metres at the point; 0 when it is not heavy). */
    get shiver() { return uniforms.uShiver.value; },
    dispose() {
      shed();
      heft?.dispose(); heft = null;
      for (const copy of heavy.values()) copy.dispose();
      heavy.clear();
    },
  };
}
