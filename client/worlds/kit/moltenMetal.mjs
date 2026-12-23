import * as THREE from 'three';

// Metal on the move: runnels of it along a floor, falls of it out of a furnace's mouth, and the sparks it throws. The
// glow is painted (a bright skin crawling downstream, a soft spill of light on what lies beside it): no lights.
const VERTEX = /* glsl */ `
  attribute vec2 flow; attribute float spill;
  varying vec2 vFlow; varying float vSpill;
  void main() { vFlow = flow; vSpill = spill; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAGMENT = /* glsl */ `
  uniform float uTime; varying vec2 vFlow; varying float vSpill;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec3 lit; if (vSpill > 0.001) { float s = vSpill * vSpill; lit = vec3(1.0, 0.3, 0.06) * s * (0.4 + 0.05 * sin(uTime * 5.0 + vFlow.y)); } else {
    float skin = noise(vec2(vFlow.x * 3.0, vFlow.y * 1.6 - uTime * 0.9)) * 0.65 + noise(vec2(vFlow.x * 7.0, vFlow.y * 4.0 - uTime * 1.7)) * 0.35;
    float middle = 1.0 - abs(vFlow.x * 2.0 - 1.0);
    float heat = clamp(skin * 0.8 + middle * 0.5, 0.0, 1.0);
    vec3 c = mix(vec3(0.42, 0.05, 0.01), vec3(1.0, 0.32, 0.04), smoothstep(0.25, 0.6, heat));
    lit = mix(c, vec3(1.0, 0.82, 0.38), smoothstep(0.68, 1.0, heat)); }
    gl_FragColor = vec4(lit, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class MoltenMetal {
  /** runnels: [{ x, z0, z1, y, width }] along z; falls: [{ x, y0, y1, z, width }] (y1 the top); sparks: [[x, y, z]]. */
  constructor(parent, { runnels = [], falls = [], sparks = [] }) {
    this.uniforms = { uTime: { value: 0 } };
    this.group = new THREE.Group();
    this.group.name = 'molten-metal';
    const metal = { position: [], flow: [], spill: [] }, glow = { position: [], flow: [], spill: [] };
    const quad = (into, points, flows, spills) => { for (const i of [0, 1, 2, 0, 2, 3]) { into.position.push(...points[i]); into.flow.push(...flows[i]); into.spill.push(spills[i]); } };
    for (const { x, z0, z1, y = 0.014, width = 0.42 } of runnels) {
      const half = width / 2, far = Math.abs(z1 - z0), wide = width * 2.6;
      quad(metal, [[x - half, y, z0], [x - half, y, z1], [x + half, y, z1], [x + half, y, z0]], [[0, 0], [0, far], [1, far], [1, 0]], [0, 0, 0, 0]);
      for (const side of [-1, 1]) quad(glow, [[x + side * half, y - 0.004, z0], [x + side * half, y - 0.004, z1], [x + side * wide, y - 0.004, z1], [x + side * wide, y - 0.004, z0]], [[0, 0], [0, far], [1, far], [1, 0]], [0.95, 0.95, 0.002, 0.002]);
    }
    for (const { x, y0, y1, z, width = 0.34 } of falls) {
      const half = width / 2, drop = y1 - y0;
      quad(metal, [[x - half, y1, z], [x - half * 0.7, y0, z], [x + half * 0.7, y0, z], [x + half, y1, z]], [[0, 0], [0, drop * 0.5], [1, drop * 0.5], [1, 0]], [0, 0, 0, 0]);
    }
    const build = (data, material, order) => {
      if (!data.spill.length) return;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
      geometry.setAttribute('flow', new THREE.Float32BufferAttribute(data.flow, 2));
      geometry.setAttribute('spill', new THREE.Float32BufferAttribute(data.spill, 1));
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = order;
      this.group.add(mesh);
    };
    const shader = (options) => new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, ...options });
    build(glow, shader({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -12 }), 1);
    build(metal, shader({ polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -20 }), 0);
    this.#sparks(sparks);
    parent.add(this.group);
  }

  #sparks(from) {
    if (!from.length) return;
    const each = 14, position = [], seed = [];
    from.forEach((p, i) => { for (let k = 0; k < each; k += 1) { position.push(...p); seed.push((i * 0.37 + k * 0.618) % 1, (i * 0.71 + k * 0.281) % 1); } });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 2));
    // sparks: thrown up and out of the metal, blown a little, gone before they are down
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute vec2 seed; uniform float uTime; varying float vLife;
        void main() { float t = fract(uTime * (0.42 + seed.y * 0.35) + seed.x), turn = seed.y * 6.283 + floor(uTime * (0.42 + seed.y * 0.35) + seed.x) * 2.4; vLife = 1.0 - t;
          vec3 p = position + vec3(cos(turn) * (0.25 + seed.x * 0.5) * t, 1.9 * t * (0.6 + seed.x) - 1.1 * t * t, sin(turn) * (0.25 + seed.x * 0.5) * t);
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(26.0 * (0.5 + seed.y) / -mv.z, 1.0, 7.0); }`,
      fragmentShader: /* glsl */ `varying float vLife; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vec3(1.0, 0.45 + 0.35 * vLife, 0.12) * vLife, 1.0); }`,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    this.group.add(points);
  }

  update(timeSec) { this.uniforms.uTime.value = timeSec % 1000; }
}
