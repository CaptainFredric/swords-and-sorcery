import * as THREE from 'three';

const MAX_IMPACTS = 5;
const LIFE_SEC = 0.90;

export class DragOonImpactEffects {
  constructor(parent) {
    this.parent = parent;
    this.shell = new THREE.SphereGeometry(1, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    this.band = new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2);
    this.impacts = [];
  }

  spawn(point, wave, at, { steel = false, ignition = false, strength = 1 } = {}) {
    let impact = this.impacts.find(item => !item.root.visible);
    if (!impact && this.impacts.length >= MAX_IMPACTS) {
      impact = this.impacts.reduce((oldest, item) => item.at < oldest.at ? item : oldest);
    }
    if (!impact) {
      const root = new THREE.Group();
      root.name = 'DragOonImpactFootprint';
      const material = () => new THREE.MeshBasicMaterial({
        transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -2,
      });
      const outer = new THREE.Mesh(this.band, material());
      const inner = new THREE.Mesh(this.band, material());
      const dome = new THREE.Mesh(this.shell, material());
      root.add(dome, outer, inner);
      this.parent.add(root);
      impact = { root, outer, inner, dome };
      this.impacts.push(impact);
    }
    Object.assign(impact, { at, wave, strength, ignition });
    const { root, outer, inner, dome } = impact;
    root.position.set(point.x, (point.y ?? 0) + 0.045, point.z);
    root.rotation.y = wave.heading ?? 0;
    root.visible = true;
    const rimColor = ignition ? 0xc45127 : steel ? 0xaaaa98 : 0xc6ae85;
    outer.material.color.setHex(rimColor);
    inner.material.color.setHex(ignition ? 0xff692f : steel ? 0xe9b783 : 0xf3c990);
    dome.material.color.setHex(rimColor);
  }

  step(now) {
    for (const { root, outer, inner, dome, at, wave, strength, ignition } of this.impacts) {
      if (!root.visible) continue;
      const age = Math.max(0, now - at);
      const life = ignition ? LIFE_SEC * 0.52 : LIFE_SEC;
      if (age >= life || at - now > 0.5) {
        root.visible = false;
        continue;
      }
      const grow = 0.62 + 0.38 * Math.min(1, age / 0.14);
      const fade = (1 - age / life) ** 1.35;
      root.scale.set(wave.width * grow, wave.height * grow, wave.length * grow);
      inner.scale.set(wave.inner, 1, wave.inner);
      outer.material.opacity = fade * strength * (ignition ? 0.23 : 0.30);
      inner.material.opacity = fade * strength * (ignition ? 0.64 : 0.51);
      dome.material.opacity = fade * strength * (ignition ? 0.06 : 0.11);
    }
  }

  dispose() {
    for (const { root, outer, inner, dome } of this.impacts) {
      root.removeFromParent();
      outer.material.dispose();
      inner.material.dispose();
      dome.material.dispose();
    }
    this.shell.dispose();
    this.band.dispose();
  }
}
