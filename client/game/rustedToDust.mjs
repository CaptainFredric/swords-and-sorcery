import * as THREE from 'three';
import { dustUniforms, dustable } from './rustWear.mjs';

// Felled lacking integrity (player.deathByRust): he does not fall. He seizes up as he stands and rusts through, from the
// feet to the crest; stands so a moment; and then a stiff wind comes across him and there is nothing holding him
// together. He goes from the top down, all of him, sword and cloth and all, and is carried off along the wind as dust.
// Looks only. A second and a bit less than a respawn, so it is always seen whole.

export const DUST = Object.freeze({ rusts: 0.85, stands: 1.12, gone: 2.02, trails: 0.85, tall: 1.95 });
const GRAINS = 420;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
/** How far gone, `age` seconds after the blow: 0 whole, 1 rusted through, 2 blown away. */
export const dustAt = (age) => (age < DUST.stands ? clamp01(age / DUST.rusts) : 1 + clamp01((age - DUST.stands) / (DUST.gone - DUST.stands)));

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const some = (i, k) => { const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return v - Math.floor(v); };
let chip = null, stuff = null;

/**
 * One knight's going to dust: `set(age, wind)` each frame while he is down so (null: he is himself again). root: his
 * model's. His plate and his sword have it built in (steelSheen.mjs, rustWear.mjs), and share its uniforms; his cloth is
 * given it by `ready`, as he first rusts, so nothing has to be built as he falls. What little is left of him (his eyes,
 * the light in his palm, the dark of his joints) simply goes as the wind comes.
 */
export class RustedToDust {
  constructor(root, uniforms = dustUniforms(), sword = null) {
    this.root = root; this.uniforms = uniforms; this.sword = sword; uniforms.uDustTall.value = DUST.tall;
    this.cloths = null; this.parts = null; this.cloud = null; this.at = new THREE.Vector3(); this.wind = new THREE.Vector3(1, 0, 0);
  }
  get active() { return Boolean(this.parts); }
  ready() {
    if (this.cloths) return;
    this.cloths = [];
    const own = new Map();
    this.root.traverse((mesh) => {
      if (!mesh.isMesh || !/^Tabard/.test(mesh.name) || Array.isArray(mesh.material)) return;
      const was = mesh.material;
      if (!own.has(was)) { const copy = was.clone(); copy.userData = { ...was.userData }; copy.onBeforeCompile = was.onBeforeCompile; copy.customProgramCacheKey = was.customProgramCacheKey; own.set(was, dustable(copy, this.uniforms)); }
      mesh.material = own.get(was);
      this.cloths.push({ mesh, was, copy: mesh.material });
    });
  }
  /** scene: what the dust blows about in; wind: { x, z }, the way it goes. */
  set(age, { wind = null, scene = null } = {}) {
    if (age === null || !(age >= 0)) { this.clear(); return; }
    if (!this.parts) this.begin(wind, scene);
    const gone = this.goneAt(age);
    this.uniforms.uDust.value = gone; this.uniforms.uDustFrom.value = this.at.y;
    for (const { mesh, casts, shown, dusts } of this.parts) { mesh.castShadow = casts && gone < 1.5; mesh.visible = shown && gone < (dusts ? 2 : 1.02); }
    this.blow(age);
  }
  goneAt(age) { return dustAt(age); }
  begin(wind, scene) {
    this.ready(); this.sword?.hold(true); this.sword?.set(0.005);
    this.parts = [];
    this.root.getWorldPosition(this.at);
    if (wind && Math.hypot(wind.x, wind.z) > 1e-4) this.wind.set(wind.x, 0, wind.z).normalize();
    this.root.traverse((mesh) => { if (mesh.isMesh) this.parts.push({ mesh, casts: mesh.castShadow, shown: mesh.visible, dusts: [mesh.material].flat().some((m) => m?.customProgramCacheKey?.().includes('|dust')) }); });
    let top = scene ?? this.root; while (top.parent) top = top.parent;
    this.cloud = this.cloudOf();
    this.cloud.visible = false;
    top.add(this.cloud);
  }
  // the dust he makes
  cloudOf() {
    chip ??= new THREE.TetrahedronGeometry(1, 0).scale(1, 0.45, 1);
    stuff ??= new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const cloud = new THREE.InstancedMesh(chip, stuff, GRAINS);
    cloud.name = 'RustDust'; cloud.frustumCulled = false;
    const tone = new THREE.Color();
    for (let i = 0; i < GRAINS; i += 1) cloud.setColorAt(i, tone.setHex([0x7a3d1c, 0x94552a, 0xb06a36, 0x5a2c15][i % 4]));
    return cloud;
  }
  // each grain leaves from its own place on him as the wind gets down to it, and is off along it, thinning
  blow(age) {
    const { cloud, wind, at } = this, since = age - DUST.stands;
    cloud.visible = since > -DUST.stands && since < DUST.gone - DUST.stands + DUST.trails;
    if (!cloud.visible) return;
    for (let i = 0; i < GRAINS; i += 1) {
      const up = some(i, 1), round = some(i, 2) * Math.PI * 2, out = 0.1 + 0.26 * some(i, 3);
      // (a few shed off him already while he rusts, and drop)
      const early = i % 9 === 0, leaves = early ? -DUST.stands + 0.15 + 0.8 * some(i, 4) : (1 - up) * 0.55 + 0.25 * some(i, 4), t = since - leaves, lasts = early ? 0.6 : 0.5 + 0.55 * some(i, 5);
      if (t < 0 || t > lasts) { cloud.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; }
      const fast = early ? 0.2 : 2.6 + 3.4 * some(i, 6), gone = early ? fast * t : fast * t * (0.55 + 0.75 * t), sway = Math.sin(t * 9 + i) * 0.09 * t;
      _p.set(at.x + Math.cos(round) * out + wind.x * gone - wind.z * sway, at.y + 0.12 + up * 1.75 + (early ? -2.4 * t * t : 0.28 * Math.sin(t * 5 + i * 1.7) * t + 0.18 * t), at.z + Math.sin(round) * out + wind.z * gone + wind.x * sway);
      if (_p.y < at.y + 0.02) _p.y = at.y + 0.02;
      const size = (0.007 + 0.034 * some(i, 7) ** 5) * (1 - (t / lasts) ** 2);
      cloud.setMatrixAt(i, _m.compose(_p, _q.setFromEuler(_e.set(t * 11 + i, t * 7, i)), _s.set(size * 1.5, size, size)));
    }
    cloud.instanceMatrix.needsUpdate = true;
  }
  /** He is whole again (a new life). */
  clear() {
    if (this.parts) {
      for (const { mesh, casts, shown } of this.parts) { mesh.castShadow = casts; mesh.visible = shown; }
      this.cloud.removeFromParent(); this.cloud.dispose(); this.sword?.hold(false);
      this.parts = null; this.cloud = null; this.uniforms.uDust.value = 0; if (this.uniforms.uDustLight) this.uniforms.uDustLight.value = 0;
    }
    // (only where it is still ours: he may have changed his colours)
    for (const { mesh, was, copy } of this.cloths ?? []) { if (mesh.material === copy) mesh.material = was; copy.dispose(); }
    this.cloths = null;
  }
  dispose() { this.clear(); }
}
