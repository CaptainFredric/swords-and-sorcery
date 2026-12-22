// A failing Fight-and-Flight on fire: at the rotor shaft, and at the drive behind the pilot. The model carries a plume at
// each, that its damage, dive and wreck clips grow and shrink; but it is modelled as a fan of solid orange spikes, which
// read as string. So the clips still say where it burns and how fiercely, and what is seen there is fire.
import * as THREE from 'three';
import { BodyFire } from './fireKit.mjs';

export const FLIGHT_EMBERS = Object.freeze(['Rotor_Thermal_Overheat_And_Ember_Plume', 'Rear_Drive_Thermal_Distress_And_Smoke']);
const _at = new THREE.Vector3(), _size = new THREE.Vector3();

export class FlightEmbers {
  /** model: the craft (either viewer's); parent: what the fires are drawn in (not the craft: they rise off it). */
  constructor(model, parent) {
    this.plumes = FLIGHT_EMBERS.flatMap((name) => {
      const node = model.getObjectByName(name);
      if (!node) return [];
      // (nothing of the spikes themselves is ever drawn; the node still moves with its clip)
      node.traverse((child) => child.layers.disableAll());
      return [{ node, fire: null, level: 0 }];
    });
    this.parent = parent;
    this.age = 0;
  }

  /** After the craft is posed. shown: whether the craft itself is. */
  update(dt, shown = true) {
    this.age += dt;
    for (const p of this.plumes) {
      let visible = shown;
      for (let n = p.node; n && visible; n = n.parent) visible = n.visible;
      p.node.updateWorldMatrix(true, false);
      const size = visible ? Math.min(1.25, p.node.getWorldScale(_size).y) : 0;
      p.level += (size - p.level) * (1 - Math.exp(-dt * 12));
      if (p.level < 0.03) { if (p.fire) p.fire.group.visible = false; continue; }
      if (!p.fire) { p.fire = new BodyFire('valkyrie', { tongues: 9, puffs: 6 }); this.parent.add(p.fire.group); }
      p.fire.group.visible = true;
      p.fire.group.position.copy(p.node.getWorldPosition(_at));
      p.fire.update({ age: this.age, level: Math.min(1, p.level), height: 0.35, radius: 0.16, size: 0.55 + 0.35 * p.level });
    }
  }

  dispose() { for (const p of this.plumes) p.fire?.dispose(); this.plumes = []; }
}
