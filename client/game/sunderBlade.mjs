import { LOOSE_BONE } from './looseSword.mjs';
import { hangSunderPlates } from './sunderPlates.mjs';

// The sword while Sunder All That Rusts is active: rusted iron drawn up onto it (sunderPlates.mjs), and the steel under
// that hot with the load: restrained structural energy, not a glow of magic. The steel holds
// a dull ember heat, as metal does under a load it should not bear, breathing slowly and catching a little on each
// beat. Only that knight's sword: its meshes wear a copy of the steel with the heat in it (the finished steel is one
// material shared by every sword) while it lasts, and the shared steel again after.

const HEAT = Object.freeze({ color: 0xc44812, base: 0.13, breath: 0.12, rate: 3.1 });

export function createSunderBlade(root) {
  const meshes = [];
  root?.traverse?.((object) => { if (object.isMesh && /^HeroSword/i.test(object.name)) meshes.push(object); });
  const originals = new Map();   // mesh -> its material(s)
  const heated = new Map();      // an original material -> its heated copy
  let on = false, plates = null;
  const heat = (material) => {
    if (!material?.isMeshStandardMaterial) return material;
    if (!heated.has(material)) {
      const copy = material.clone();
      copy.emissive.setHex(HEAT.color);
      copy.emissiveIntensity = HEAT.base;
      // Material.clone() JSON-serializes userData, turning any cloned THREE.Color restEmissive into 0 (NaN on copy/lerp -> black).
      copy.userData = { ...copy.userData, restEmissive: copy.emissive.clone(), preserveEmissive: true };
      heated.set(material, copy);
    }
    return heated.get(material);
  };
  return {
    /** Heat the blade (or let it cool) and breathe the heat at `timeSec`. */
    set(active, timeSec = 0) {
      if (active && !on) {
        for (const mesh of meshes) {
          originals.set(mesh, mesh.material);
          mesh.material = Array.isArray(mesh.material) ? mesh.material.map(heat) : heat(mesh.material);
        }
      } else if (!active && on) {
        for (const [mesh, material] of originals) mesh.material = material;
        originals.clear();
      }
      on = Boolean(active);
      if (on) plates ??= hangSunderPlates(root?.getObjectByName?.(LOOSE_BONE));
      plates?.update(on, timeSec);
      if (!on) return;
      const beat = 0.5 + 0.5 * Math.sin(timeSec * HEAT.rate);
      for (const copy of heated.values()) copy.emissiveIntensity = HEAT.base + HEAT.breath * beat * beat;
    },
    /** A blow landed: the iron on it is knocked loose, and drawn back. */
    kick(force = 1) { plates?.kick(force); },
    dispose() {
      this.set(false);
      plates?.dispose(); plates = null;
      for (const copy of heated.values()) copy.dispose();
      heated.clear();
    },
  };
}
