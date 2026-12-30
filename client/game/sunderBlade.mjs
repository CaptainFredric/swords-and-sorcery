import * as THREE from 'three';
import { GREAT_SUNDER } from '../../shared/src/greatSunder.mjs';
import { LOOSE_BONE } from './looseSword.mjs';
import { BladeShards, OBSIDIAN, bladeState } from './obsidianBlade.mjs';
import { SHIVER, hangSunderHeft, heavySteel } from './sunderHeft.mjs';

// The sword while Sunder All That Rusts is active: far too heavy for its size, dark, and humming with it
// (sunderHeft.mjs). Only that knight's sword: its meshes wear a copy of the steel with the weight in it (the finished
// steel is one material shared by every sword) while it lasts, and the shared steel again after.

// A great Sunder's (`great`: { since, left }, obsidianBlade.mjs) is cracked, then black glass, then itself again.

export function createSunderBlade(root) {
  const meshes = [], bone = root?.getObjectByName?.(LOOSE_BONE) ?? null, shape = bone?.userData.sword;
  root?.traverse?.((object) => { if (object.isMesh && /^HeroSword/i.test(object.name)) meshes.push(object); });
  const originals = new Map();   // mesh -> its material(s)
  const heavy = new Map();       // an original material -> its heavy copy
  const uniforms = { uHeft: { value: 0 }, uShiver: { value: 0 }, uShiverAt: { value: 0 }, uGreat: { value: 0 }, uGlass: { value: 0 }, uCrack: { value: 0 }, uGlow: { value: 0 }, uVein: { value: new THREE.Color(OBSIDIAN.vein) } };
  let on = false, worn = false, heft = null, shards = null, was = null, trying = null;
  const become = (great, timeSec) => {
    const now = on && great ? bladeState(great.since, great.left) : null;
    // (the glass off it, it is only his sword again, however much weight there still is to go)
    uniforms.uGreat.value = now || (uniforms.uGreat.value && !on) ? 1 : 0; uniforms.uGlass.value = now?.glass ? 1 : 0; uniforms.uCrack.value = now?.crack ?? 0; uniforms.uGlow.value = now?.glow ?? 0;
    // (only as it happens: not for whoever comes round the corner afterward)
    const fresh = great && now ? now.glass ? great.since - GREAT_SUNDER.blowSec : great.since - GREAT_SUNDER.plantSec : 0;
    if ((now?.glass ?? false) !== (was?.glass ?? false) ? !now?.glass || fresh < 0.3 : now?.crack > 0 && !(was?.crack > 0) && fresh < 0.3) {
      if (!shards) { shards = new BladeShards(bone); const at = new THREE.Vector3(); shards.floorY = () => root.getWorldPosition(at).y; }
      shards.burst(timeSec, now?.glass ? {} : now ? { few: true } : { glass: true });
    }
    was = now; shards?.update(timeSec);
  };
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
    /** Its shader built now, out of sight, and not in the middle of the first blow. */
    ready(renderer, camera, scene) {
      if (worn || !meshes.length) return;
      wear();
      try { for (const mesh of meshes) renderer.compile(mesh, camera, scene); } catch { /* (it is built as it is first worn, then) */ } finally { shed(); }
      // (and a few frames of it are drawn, with none of the weight in it: it looks just as it did, and the card has met it)
      trying = { wait: 90, frames: 4 };
    },
    /** Weigh the blade down (or let it go light again), at `timeSec`. */
    set(active, timeSec = 0, { immediate = false, great = null } = {}) {
      on = Boolean(active);
      if (!on && immediate) {
        heft?.reset?.();
        if (worn) shed();
        shards?.dispose(); shards = null; was = null; become(null, timeSec);
        uniforms.uHeft.value = 0;
        uniforms.uShiver.value = 0;
        return;
      }
      if (on) heft ??= hangSunderHeft(bone);
      heft?.update(on, timeSec);
      become(great, timeSec);
      const share = heft?.heft ?? 0;
      if (on) trying = null; else if (trying) { if (trying.wait > 0) trying.wait -= 1; else if ((trying.frames -= 1) < 0) trying = null; }
      const tried = trying?.wait === 0;
      if ((share > 0.004 || tried) && !worn) wear(); else if (share <= 0.004 && worn && !on && !tried) shed();
      uniforms.uHeft.value = share; uniforms.uShiver.value = (heft?.shiver ?? 0) * share; uniforms.uShiverAt.value = (timeSec * SHIVER.rate) % (Math.PI * 2);
    },
    /** A blow landed: it rings with it. */
    kick(force = 1) { heft?.kick(force); },
    /** How hard it is shivering in the hand (metres at the point; 0 when it is not heavy). */
    get shiver() { return uniforms.uShiver.value; },
    dispose() {
      shed();
      heft?.dispose(); heft = null;
      shards?.dispose(); shards = null;
      for (const copy of heavy.values()) copy.dispose();
      heavy.clear();
    },
  };
}
