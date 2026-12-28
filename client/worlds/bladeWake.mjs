import * as THREE from 'three';

// The air a great blade has just been through: a pale ribbon from where it was to where it is, only while it is going
// fast enough to leave one.

const STEPS = 12, LASTS = 0.13, SLOW = 5, FAST = 16, MOST = 0.6;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class BladeWake {
  /** blade: the object whose -y the steel runs along; from, to: the part of it that leaves a wake (metres down it). */
  constructor(parent, blade, from, to) {
    Object.assign(this, { parent, blade, from, to, past: [] });
    const geometry = new THREE.BufferGeometry(), index = [];
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STEPS * 6), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(STEPS * 8).fill(1), 4).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < STEPS - 1; i += 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0xfff1d6, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    Object.assign(this.mesh, { name: 'blade-wake', frustumCulled: false, visible: false, renderOrder: 3 });
    parent.add(this.mesh);
  }

  update(now) {
    const { past, mesh } = this, last = past[0];
    if (last && now <= last.at) { if (now < last.at) past.length = 0; return; }
    if (last && now - last.at > 0.1) past.length = 0; // (looked away from, or moved in time: nothing was cut between)
    this.blade.updateWorldMatrix(true, false);
    this.parent.updateWorldMatrix(true, false);
    const a = this.parent.worldToLocal(this.blade.localToWorld(_a.set(0, -this.from, 0))).toArray(), b = this.parent.worldToLocal(this.blade.localToWorld(_b.set(0, -this.to, 0))).toArray();
    const speed = past.length ? Math.hypot(...b.map((v, i) => v - past[0].b[i])) / (now - past[0].at) : 0;
    past.unshift({ at: now, a, b, strength: THREE.MathUtils.smoothstep(speed, SLOW, FAST) });
    while (past.length > STEPS || (past.length && now - past.at(-1).at > LASTS)) past.pop();
    mesh.visible = past.length > 1 && past.some((p) => p.strength > 0.02);
    if (!mesh.visible) return;
    const { position, color } = mesh.geometry.attributes;
    for (let i = 0; i < STEPS; i += 1) {
      const p = past[Math.min(i, past.length - 1)], alpha = MOST * p.strength * Math.max(0, 1 - (now - p.at) / LASTS);
      position.setXYZ(i * 2, ...p.a); position.setXYZ(i * 2 + 1, ...p.b);
      color.setW(i * 2, 0); color.setW(i * 2 + 1, alpha);
    }
    position.needsUpdate = color.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
