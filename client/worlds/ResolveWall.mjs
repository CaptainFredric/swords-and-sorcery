import * as THREE from 'three';

// The boundary of resolve: how far a knight can bring himself to go, as he sees it. Not a storm and not a dome. Far
// off it is hardly there, a breath of pale blue over the country with a little straw in it; the nearer he comes the
// warmer, thicker and more golden it stands in front of him, and only in front of him: the far side stays a breath.
// Where a knight tries it and finds he cannot, it brightens and the brightness runs out along it.
//
// Its thickness is real: several skins one behind another, drawn apart as he nears, so gold has depth to look into.
// One mesh, one draw; the ring's size, place and his nearness are all worked out on the card.

const SEGMENTS = 144, ROWS = 6, SKINS = 5;
export const RESOLVE = Object.freeze({
  feel: 26,        // metres from him at which the wall begins to warm
  height: 15,      // how tall it stands far off (and a little taller near)
  thick: 1.5,      // metres between its first skin and its last, at his nose
  pulseSec: 1.6,
});

function wallGeometry() {
  const at = [], index = [];
  for (let s = 0; s < SKINS; s += 1) {
    const base = at.length / 3;
    for (let r = 0; r <= ROWS; r += 1) for (let i = 0; i <= SEGMENTS; i += 1) at.push(i / SEGMENTS, (r / ROWS) ** 1.6, s / (SKINS - 1));
    for (let r = 0; r < ROWS; r += 1) for (let i = 0; i < SEGMENTS; i += 1) {
      const a = base + r * (SEGMENTS + 1) + i, b = a + SEGMENTS + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  return geometry;
}

const VERTEX = /* glsl */ `
  uniform vec3 uCenter; uniform float uRadius; uniform vec3 uEye; uniform float uFeel; uniform float uHeight; uniform float uThick;
  varying vec3 vAt; varying float vUp; varying float vSkin; varying float vNear; varying float vAround;
  void main() {
    float a = position.x * 6.28318530718;
    vec2 out2 = vec2(cos(a), sin(a));
    vec2 ring = uCenter.xz + out2 * uRadius;
    float near = 1.0 - clamp(distance(ring, uEye.xz) / uFeel, 0.0, 1.0);
    near = near * near * (3.0 - 2.0 * near);
    vec3 p = vec3(ring.x, uCenter.y, ring.y);
    p.xz += out2 * position.z * mix(0.12, uThick, near);
    p.y += position.y * uHeight * mix(1.0, 1.25, near) - 0.6;
    vAt = p; vUp = position.y; vSkin = position.z; vNear = near; vAround = a * uRadius;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;

const FRAGMENT = /* glsl */ `
  uniform vec3 uEye; uniform float uFeel; uniform float uTime; uniform vec4 uPulse; uniform float uShow; uniform float uCalm; uniform float uDuel;
  varying vec3 vAt; varying float vUp; varying float vSkin; varying float vNear; varying float vAround;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float strand(float x, float t) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i + t), hash(i + 1.0 + t), f); }
  void main() {
    // nearness again, now by true distance: what is level with him is nearest, what is over his head is not
    float d = distance(vAt, uEye + vec3(0.0, 0.2, 0.0));
    float near = 1.0 - clamp(d / uFeel, 0.0, 1.0);
    near = near * near * (3.0 - 2.0 * near);
    float close = pow(near, 2.6);
    // slow strands, rising
    float drift = uTime * (1.0 - uCalm);
    float s = strand(vAround * 0.55 + vSkin * 7.0, 3.0) * 0.6 + strand(vAround * 1.9 - vSkin * 11.0, 17.0) * 0.4;
    float rise = 0.5 + 0.5 * sin(vAt.y * 0.9 - drift * 0.8 + s * 9.0 + vSkin * 2.0);
    float body = mix(0.75 + 0.25 * s, 0.45 + 0.75 * s * rise, near);
    // it stands on the ground and thins away overhead
    float foot = exp(-max(vAt.y, 0.0) * mix(0.9, 0.55, near));
    float fade = pow(1.0 - vUp, 1.15);
    vec3 blue = vec3(0.60, 0.79, 0.95), straw = vec3(0.95, 0.89, 0.66), gold = vec3(1.0, 0.72, 0.20);
    vec3 color = mix(mix(blue, straw, 0.18 + 0.35 * s), straw, smoothstep(0.0, 0.45, near));
    color = mix(color, gold, smoothstep(0.25, 0.9, near));
    float alpha = (0.062 + 0.040 * foot) * fade * body;
    alpha += (0.13 * near + 0.26 * close) * fade * body * (0.8 + 0.45 * foot);
    // (a duel's: warm all the way round, and red where it meets the ground)
    color = mix(color, mix(vec3(1.0, 0.60, 0.22), vec3(0.93, 0.20, 0.13), clamp(foot * 1.15, 0.0, 1.0)), uDuel * 0.82);
    alpha += uDuel * (0.05 + 0.20 * foot) * fade * body;
    // where a will was tried
    float age = uPulse.w;
    if (age >= 0.0 && age < 1.0) {
      float r = distance(vAt.xz, uPulse.xy), front = age * 17.0;
      float wave = exp(-pow((r - front) / (0.8 + age * 2.4), 2.0)) * (1.0 - age) + exp(-r * r * 0.35) * pow(1.0 - age, 2.0) * 0.8;
      wave *= exp(-max(vAt.y - 1.2, 0.0) * 0.45);
      color = mix(color, vec3(1.0, 0.86, 0.48), clamp(wave, 0.0, 1.0));
      alpha += wave * 0.32;
    }
    // (a skin his own eyes are in dissolves rather than filling the view)
    alpha *= smoothstep(0.15, 0.9, distance(vAt, cameraPosition));
    gl_FragColor = vec4(color, clamp(alpha * uShow, 0.0, 0.62));
    #include <colorspace_fragment>
  }`;

export class ResolveWall {
  /** duel: the ring of two knights at each other (shared/sim/edgeDuels.mjs), red and gold wherever it is seen from. */
  constructor(parent, { duel = false } = {}) {
    this.duel = duel;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: {
        uCenter: { value: new THREE.Vector3() }, uRadius: { value: 1 }, uEye: { value: new THREE.Vector3() }, uFeel: { value: RESOLVE.feel },
        uHeight: { value: RESOLVE.height }, uThick: { value: RESOLVE.thick }, uTime: { value: 0 }, uPulse: { value: new THREE.Vector4(0, 0, 0, -1) },
        uShow: { value: 1 }, uCalm: { value: 0 }, uDuel: { value: duel ? 1 : 0 },
      },
    });
    this.mesh = new THREE.Mesh(wallGeometry(), this.material);
    this.mesh.name = 'boundary of resolve';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.pulse = null;
    parent.add(this.mesh);
  }

  /** A knight tried it here ({ x, z }), at `at` (the game's clock). */
  refused({ x, z }, at) { this.pulse = { x, z, at }; }

  /** show: 0..1, how much of it is there (one that is opening, or has let go). */
  update({ center, radius, eye, timeSec, calm = false, show = 1 }) {
    const u = this.material.uniforms;
    u.uCenter.value.set(center.x, center.y ?? 0, center.z);
    u.uRadius.value = radius;
    u.uShow.value = show;
    // (a small ring is all near: what warms is measured against it, or the whole of it would be gold at once)
    u.uFeel.value = Math.min(RESOLVE.feel, Math.max(this.duel ? 2.6 : 5, radius * 0.7));
    u.uHeight.value = this.duel ? 1.2 + 3.4 * show : Math.min(RESOLVE.height, 6 + radius * 0.2);
    u.uThick.value = Math.min(RESOLVE.thick, 0.5 + radius * 0.03);
    if (eye) u.uEye.value.set(eye.x, (eye.y ?? 0) + 1, eye.z);
    u.uTime.value = timeSec % 10000;
    u.uCalm.value = calm ? 1 : 0;
    const age = this.pulse ? (timeSec - this.pulse.at) / RESOLVE.pulseSec : -1;
    if (this.pulse && age >= 1) this.pulse = null;
    u.uPulse.value.set(this.pulse?.x ?? 0, this.pulse?.z ?? 0, 0, this.pulse && age >= 0 ? age : -1);
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); }
}
