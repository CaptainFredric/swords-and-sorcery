import * as THREE from 'three';
import { edgeCountry } from '../../shared/worlds/edgeCountries.mjs';
import { EdgeCountryRenderer } from './StandingGroundRenderer.mjs';
import { BACKDROP_MOODS, backdropLighting } from './kit/backdrop.mjs';
import { seededRandom, shadeColor, valueNoise } from './kit/facetKit.mjs';

// The Cold Shoulder, drawn: the same hand as the first country in another season. Snow lies on whatever faces up and
// has no roof over it, the lake is frozen, and a little more of it is always coming down.

const RADIUS = 440;
export const COLD_SHOULDER_LIGHTING = Object.freeze({
  ...backdropLighting({
    background: 0xb3bfcb,
    fog: Object.freeze({ color: 0xb3bfcb, density: 0.0034 }),
    hemisphere: Object.freeze({ skyColor: 0xd5e1f0, groundColor: 0x8a93a0, intensity: 2.05 }),
    sun: Object.freeze({ color: 0xffdcb4, intensity: 2.9, position: Object.freeze([28, 25, -20]) }),
    sky: Object.freeze({ zenith: 0x7f9ab8, horizon: 0xdfd8d0, below: 0x8b97a5 }),
  }, { radius: RADIUS, density: 0.0034 }),
  cameraFar: 720,
});

const SNOW = 0xdde6ee;
const WINTER = Object.freeze({
  lighting: COLD_SHOULDER_LIGHTING, seed: 2203, radius: RADIUS, paving: 0x8e949c, mood: BACKDROP_MOODS.winter, backdropSeed: 37, hills: 1.5, ivy: false, ruts: 0x8f8578, bank: 0x9a948b, trodden: 0,
  ground: { base: 0xd0dae4, light: 0xe0e8ee, dark: 0xbccad8, dry: 0xb9c0c2, dryness: 0.6 },
  tufts: { count: 1500, base: 0x8b8468, tip: 0xb1a57f, pale: 0xc7bd9c, flowers: [] },
});

export class ColdShoulderRenderer extends EdgeCountryRenderer {
  constructor(scene) { super(scene, edgeCountry('cold-shoulder'), WINTER); }

  // (the country is built inside the parent's constructor, before private methods of this class exist: these are not)
  dress(squares, rand) {
    this.laySnow(squares);
    this.freezeMere();
    this.letItSnow(rand);
  }

  // whatever faces up is white, unless it is under a roof or was never cold (metal, and the ground's own colours)
  laySnow(squares) {
    const snow = shadeColor(SNOW, 1), rooms = this.country.dwellings;
    for (const batch of squares) for (const name of ['stone', 'wood', 'foliage', 'cloth']) {
      const out = batch[name];
      if (!out?.triangleCount) continue;
      // (a pine's boughs are steep, and hold what they can: some of it has slid off)
      const steep = name === 'foliage' ? 0.26 : 0.42, holds = name === 'foliage' ? 0.86 : 0.96;
      const { positions: p, normals: n, colors: c } = out;
      for (let i = 0; i < p.length; i += 9) {
        const up = n[i + 1];
        if (up < steep) continue;
        const [x, y, z] = [0, 1, 2].map((k) => (p[i + k] + p[i + 3 + k] + p[i + 6 + k]) / 3);
        if (rooms.some((d) => y < d.walls - 0.05 && Math.abs(x - d.x) < d.sx / 2 - 0.3 && Math.abs(z - d.z) < d.sz / 2 - 0.3)) continue;
        const lies = Math.min(1, (up - steep) / 0.24) * (name === 'foliage' ? 0.1 + valueNoise(x * 2.3 + y, z * 2.3 - y, 77) * 1.25 : 0.72 + valueNoise(x * 1.7, z * 1.7, 77) * 0.42), share = Math.min(holds, lies);
        for (let k = 0; k < 9; k += 3) { c[i + k] += (snow.r - c[i + k]) * share; c[i + k + 1] += (snow.g - c[i + k + 1]) * share; c[i + k + 2] += (snow.b - c[i + k + 2]) * share; }
      }
    }
  }

  // the lake: dark ice, clearer toward the middle, cracked, with the snow blown in over its edge
  freezeMere() {
    const { x, z, radius } = this.country.mere, rand = seededRandom(58), rings = 9, sides = 56, pos = [], col = [];
    const edge = (a) => radius * (0.93 + valueNoise(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, 41) * 0.16);
    const deep = shadeColor(0x55809a, 1), pale = shadeColor(0x8db3c6, 1), snow = shadeColor(SNOW, 1);
    const at = (r, s) => { const a = s / sides * Math.PI * 2, d = edge(a) * r / rings; return [x + Math.cos(a) * d, z + Math.sin(a) * d]; };
    const tone = (px, pz, r) => { const n = valueNoise(px * 0.16, pz * 0.16, 12), drift = Math.max(0, valueNoise(px * 0.11 + 9, pz * 0.11, 66) - 0.55) * 1.6; return deep.clone().lerp(pale, n * 0.9).lerp(snow, Math.min(1, Math.max(0, r / rings - 0.8) * 4.4 + drift)); };
    const push = (pt, y, c) => { pos.push(pt[0], y, pt[1]); col.push(c.r, c.g, c.b); };
    for (let r = 0; r < rings; r += 1) for (let s = 0; s < sides; s += 1) {
      const [a, b, c, d] = [at(r, s), at(r + 1, s), at(r + 1, s + 1), at(r, s + 1)];
      for (const [pt, k] of [[a, r], [c, r + 1], [b, r + 1], [a, r], [d, r], [c, r + 1]]) push(pt, 0.05, tone(pt[0], pt[1], k));
    }
    // cracks: crooked white lines, forking as they go
    const line = (px, pz, a, long, wide) => {
      let [u, v, turn] = [px, pz, a];
      for (let k = 0; k < long; k += 1) {
        const step = 0.7 + rand() * 0.9, [nu, nv] = [u + Math.cos(turn) * step, v + Math.sin(turn) * step], w = wide * (1 - k / long * 0.7);
        if (Math.hypot(nu - x, nv - z) > radius * 0.9) return;
        const [sx, sz] = [-Math.sin(turn) * w, Math.cos(turn) * w];
        for (const pt of [[u + sx, v + sz], [nu + sx, nv + sz], [nu - sx, nv - sz], [u + sx, v + sz], [nu - sx, nv - sz], [u - sx, v - sz]]) push(pt, 0.056, snow);
        if (wide > 0.03 && rand() < 0.24) line(nu, nv, turn + (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.6), Math.round(long * 0.5), wide * 0.6);
        [u, v, turn] = [nu, nv, turn + (rand() - 0.5) * 0.7];
      }
    };
    for (let i = 0; i < 9; i += 1) line(x + (rand() - 0.5) * 18, z + (rand() - 0.5) * 18, rand() * 6.3, 16, 0.045);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geometry.computeVertexNormals();
    const ice = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.05 });
    this.extra.push(ice);
    const mesh = new THREE.Mesh(geometry, ice);
    mesh.receiveShadow = true; mesh.name = 'the-mere';
    this.group.add(mesh);
  }

  // snow in the air: one box of flakes that goes with whoever looks, and never falls indoors
  letItSnow(rand) {
    const COUNT = 1100, seeds = new Float32Array(COUNT * 3);
    for (let i = 0; i < seeds.length; i += 1) seeds[i] = rand();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    const rooms = this.country.dwellings.map((d) => new THREE.Vector4(d.x, d.z, d.sx / 2, d.sz / 2));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { time: { value: 0 }, tall: { value: 800 }, rooms: { value: rooms } },
      vertexShader: `uniform float time; uniform float tall; uniform vec4 rooms[${rooms.length}]; varying float seen;
        void main() {
          vec3 box = vec3(44.0, 18.0, 44.0), seed = position;
          vec3 p = seed * box + vec3(time * (0.5 + seed.y * 0.5) + sin(time * 0.7 + seed.x * 40.0) * 0.35, -time * (0.8 + seed.z * 0.7), time * 0.25 + cos(time * 0.6 + seed.z * 40.0) * 0.35);
          p = mod(p - cameraPosition, box) - box * 0.5 + cameraPosition;
          vec4 v = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * v;
          float far = length(v.xyz);
          seen = smoothstep(0.6, 2.0, far) * (1.0 - smoothstep(14.0, 22.0, far)) * step(0.0, p.y);
          for (int i = 0; i < ${rooms.length}; i++) { vec2 d = abs(p.xz - rooms[i].xy) - rooms[i].zw; if (d.x < 0.4 && d.y < 0.4 && p.y < 5.5) seen = 0.0; }
          gl_PointSize = clamp((0.022 + seed.y * 0.02) * tall / max(0.4, -v.z), 1.0, 9.0);
        }`,
      fragmentShader: `varying float seen;
        void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5 || seen < 0.01) discard; gl_FragColor = vec4(0.93, 0.96, 1.0, seen * 0.85 * (1.0 - smoothstep(0.25, 0.5, d))); }`,
    });
    this.extra.push(material);
    this.flakes = new THREE.Points(geometry, material);
    this.flakes.frustumCulled = false; this.flakes.name = 'falling-snow';
    this.flakes.onBeforeRender = (renderer) => { material.uniforms.tall.value = renderer.domElement.height; };
    this.group.add(this.flakes);
  }

  update(timeSec, camera = null) {
    super.update(timeSec, camera);
    if (this.flakes) this.flakes.material.uniforms.time.value = timeSec % 3600;
  }
}
