import * as THREE from 'three';
import { RustedToDust } from './rustedToDust.mjs';

// Ascended (player.deathByAscension: a Rite of Ascension, or a Valkyrie Dive). He does not fall. Light fills him from
// the breast out, he is taken up off the ground with his arms open, and goes to it from the feet, in motes that rise.
// 'giver': his own doing, and he goes up slowly, in a shaft of light, all of it seen. 'taken': another's, and it is
// quicker, lower and has no light from above: he is caught up in it. Looks only, and over before he could be back.

export const ASCENT = Object.freeze({
  giver: Object.freeze({ fills: 0.6, rises: 0.25, up: 2.6, goes: 1.35, gone: 2.35, trails: 0.6 }),
  taken: Object.freeze({ fills: 0.28, rises: 0.1, up: 1.15, goes: 0.7, gone: 1.55, trails: 0.55 }),
});
const MOTES = 300;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { const s = clamp01(v); return s * s * (3 - 2 * s); };
export const ascentOf = (how) => ASCENT[how] ?? ASCENT.taken;
/** How far gone: 0 whole, 1 all light, 2 gone. */
export const ascentAt = (how, age) => { const A = ascentOf(how); return age < A.goes ? clamp01(age / A.fills) : 1 + clamp01((age - A.goes) / (A.gone - A.goes)); };
/** How high off the ground he is. */
export const ascentRise = (how, age) => { const A = ascentOf(how); return A.up * smooth((age - A.rises) / (A.gone - A.rises)); };
/** His arms come open as he goes up, and his face to the light (over the pose: { bone, axis, angle }). */
export function ascentTurns(how, age) {
  const k = smooth(age / (ascentOf(how).fills * 1.3)), sway = Math.sin(age * 2.6) * 0.05 * k;
  return [
    { bone: 'upper_arm.L', axis: [0, 0, 1], angle: -0.95 * k + sway }, { bone: 'upper_arm.R', axis: [0, 0, 1], angle: 0.95 * k - sway },
    { bone: 'spine', axis: [1, 0, 0], angle: 0.14 * k }, { bone: 'head', axis: [1, 0, 0], angle: 0.42 * k },
  ];
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const some = (i, k) => { const v = Math.sin(i * 73.1 + k * 31.7) * 43758.5453; return v - Math.floor(v); };
// (a shaft of light: nothing at its foot, its head and round its edge, however it is seen)
const shaftStuff = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, uniforms: { uLit: { value: 0 }, uAt: { value: 0 } },
  vertexShader: 'varying float vUp; varying float vFace; varying float vRound; void main(){ vUp=uv.y; vRound=uv.x; vec4 at=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*vec3(normal.x,0.,normal.z)); vFace=abs(dot(n,normalize(vec3(-at.x,0.,-at.z)))); gl_Position=projectionMatrix*at; }',
  fragmentShader: 'uniform float uLit; uniform float uAt; varying float vUp; varying float vFace; varying float vRound; void main(){ float beams=.72+.28*sin(vRound*43.98+uAt*.8)*sin(vRound*18.85-uAt*.5); float k=smoothstep(0.,.05,vUp)*pow(1.-vUp,1.3)*pow(vFace,2.6)*beams; gl_FragColor=vec4(vec3(1.,.8,.44)*k*uLit,1.); }',
});
const glow = () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
let mote = null, moteStuff = null, shaftForm = null;


export class AscendedToLight extends RustedToDust {
  constructor(root, uniforms, sword = null, how = 'taken') { super(root, uniforms, sword); this.how = how; this.shaft = null; }
  goneAt(age) { return ascentAt(this.how, age); }
  begin(wind, scene) {
    super.begin(wind, scene);
    this.uniforms.uDustLight.value = 1;
    if (this.how !== 'giver') return;
    shaftForm ??= new THREE.CylinderGeometry(1.3, 0.8, 1, 32, 1, true).translate(0, 0.5, 0);
    this.shaft = new THREE.Mesh(shaftForm, shaftStuff());
    this.shaft.name = 'AscentShaft'; this.shaft.frustumCulled = false; this.shaft.position.copy(this.at); this.shaft.scale.set(1, 15, 1);
    this.cloud.parent.add(this.shaft);
  }
  cloudOf() {
    mote ??= new THREE.OctahedronGeometry(1, 0); moteStuff ??= glow();
    const cloud = new THREE.InstancedMesh(mote, moteStuff, MOTES), tone = new THREE.Color();
    cloud.name = 'AscentMotes'; cloud.frustumCulled = false;
    for (let i = 0; i < MOTES; i += 1) cloud.setColorAt(i, tone.setHex([0xffd98a, 0xffc05c, 0xfff0c8, 0xffe2a4][i % 4]));
    return cloud;
  }
  // each leaves from its own place on him as the light gets to it (the feet first), and goes up, round and out
  blow(age) {
    const A = ascentOf(this.how), { cloud, at, shaft } = this, rise = ascentRise(this.how, age);
    this.uniforms.uDustFrom.value = at.y + rise;
    if (shaft) shaft.material.uniforms.uAt.value = age;
    if (shaft) shaft.material.uniforms.uLit.value = 0.62 * smooth(age / 0.5) * (1 - smooth((age - A.gone + 0.1) / A.trails));
    cloud.visible = age < A.gone + A.trails;
    if (!cloud.visible) return;
    for (let i = 0; i < MOTES; i += 1) {
      const up = some(i, 1), early = i % 5 === 0, leaves = early ? 0.1 + some(i, 4) * A.goes : A.goes + (A.gone - A.goes) * clamp01(up * 0.75 + 0.25 * some(i, 4)), t = age - leaves, lasts = 0.45 + 0.6 * some(i, 5);
      if (t < 0 || t > lasts) { cloud.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; }
      const round = some(i, 2) * Math.PI * 2 + t * (0.8 + 1.4 * some(i, 6)), out = 0.12 + 0.26 * some(i, 3) + t * 0.35;
      _p.set(at.x + Math.cos(round) * out, at.y + ascentRise(this.how, leaves) + 0.1 + up * 1.75 + t * (1.5 + 2.6 * some(i, 7)), at.z + Math.sin(round) * out);
      const size = (0.008 + 0.022 * some(i, 8) ** 3) * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * t / lasts));
      cloud.setMatrixAt(i, _m.compose(_p, _q, _s.set(size, size * 1.7, size)));
    }
    cloud.instanceMatrix.needsUpdate = true;
  }
  clear() {
    super.clear();
    if (this.shaft) { this.shaft.removeFromParent(); this.shaft.material.dispose(); this.shaft = null; }
  }
}
