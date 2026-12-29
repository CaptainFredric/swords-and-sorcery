// What each element is made of on the Disaster's wave and in its trails, so that they are told apart by their matter and
// not by a tint: Fire is a mane of flame off the wave's edge and hanging fire along the trail, Frost is teeth of ice,
// Lightning a bolt struck over and over from end to end, Steel a forged crescent and a drift of blades. Presentation
// only: where the wave is, what it reaches and how long a trail stays are the room's.
import * as THREE from 'three';
import { FIRE_LOOKS, LAID_OVER, NOISE, Pieces, raw } from '../worlds/fireKit.mjs';
import { ELEMENT_LOOKS, boltMaterial, boltStrips, crystalGeometry, shyOfEye } from './elementKit.mjs';
import { windbladeSurfacePoint } from './disasterWavePresentation.mjs';
import { STRANDS, strandAngle, strandPiece, wakeSamplePath } from './disasterWakeGeometryData.mjs';

const TAU = Math.PI * 2;
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const place = new THREE.Object3D(), along = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, 1);

const steelMaterial = () => new THREE.MeshStandardMaterial({ color: 0xdde4ec, metalness: 0.42, roughness: 0.3, emissive: 0x4d5a68, emissiveIntensity: 0.55, flatShading: true, side: THREE.DoubleSide });

// --- on the wave (its own frame: +Z the way it goes, as windbladeSurfacePoint has it) -------------------------------
/** Steel: the leading edge forged, thin before and behind with a ridge down the middle, running out to two points. */
function crescentGeometry() {
  const at = [], n = 26, row = (i) => {
    const t = i / n, swell = Math.sin(Math.PI * t) ** 0.6, lead = windbladeSurfacePoint(t, 0, 0), deep = 0.36 * swell;
    return [[lead.x, 0, lead.z + 0.05], [lead.x * 0.985, 0.075 * swell, lead.z - deep * 0.42], [lead.x * 0.96, 0, lead.z - deep], [lead.x * 0.985, -0.075 * swell, lead.z - deep * 0.42]];
  };
  for (let i = 1; i <= n; i += 1) {
    const a = row(i - 1), b = row(i);
    for (let k = 0; k < 4; k += 1) { const j = (k + 1) % 4; at.push(...a[k], ...a[j], ...b[k], ...a[j], ...b[j], ...b[k]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.computeVertexNormals();
  return g;
}

/** Fire: a mane of it, streaming back and up off the whole edge, and a shorter one beneath. */
function maneGeometry(sheets = [[0.62, 1.35], [0.3, 1.05], [-0.26, 0.85]]) {
  const at = [], uv = [], index = [], across = 40, back = 8;
  for (const [rise, reach] of sheets) {
    const from = at.length / 3;
    for (let i = 0; i <= across; i += 1) for (let j = 0; j <= back; j += 1) {
      const t = i / across, v = j / back, span = Math.sin(Math.PI * t) ** 0.7, lead = windbladeSurfacePoint(t, 0.02, 0);
      at.push(lead.x * (1 - 0.12 * v), rise * span * v ** 1.25, lead.z - v * reach * (0.45 + 0.55 * span)); uv.push(t, v);
      if (i && j) { const r = back + 1, a = from + (i - 1) * r + j - 1, b = from + i * r + j - 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  return g;
}
function maneMaterial() {
  const l = FIRE_LOOKS.disaster;
  return new THREE.ShaderMaterial({ ...LAID_OVER, uniforms: { time: { value: 0 }, cCore: { value: raw(l.core) }, cMid: { value: raw(l.mid) }, cEdge: { value: raw(l.edge) } },
    vertexShader: 'varying vec2 vAt; varying float vNear; void main(){ vAt=uv; vec4 p=modelViewMatrix*vec4(position,1.); vNear=smoothstep(.4,1.6,-p.z); gl_Position=projectionMatrix*p; }',
    fragmentShader: `varying vec2 vAt; varying float vNear; uniform float time; uniform vec3 cCore,cMid,cEdge; ${NOISE}
      void main(){
        float v=vAt.y, n=fbm(vec2(vAt.x*6.,v*1.9-time*6.5)), fingers=vn(vec2(vAt.x*17.+n*1.6,v*1.1-time*4.6));
        float f=1.12-v*1.2+(n-.5)*1.15-(1.-fingers)*v*1.35; f*=smoothstep(0.,.1,vAt.x)*smoothstep(1.,.9,vAt.x);
        float body=smoothstep(.12,.36,f)*vNear; if(body<.01) discard;
        vec3 c=mix(cEdge,cMid,smoothstep(.15,.55,f)); c=mix(c,cCore,smoothstep(.72,1.1,f));
        gl_FragColor=vec4(c*body,body*.62);
      }` });
}

/** Gale: its slipstream, ribbons of wind drawn out behind the edge, longer than anything else on it. */
function slipstreamMaterial() {
  const l = ELEMENT_LOOKS.gale;
  return new THREE.ShaderMaterial({ ...LAID_OVER, uniforms: { time: { value: 0 }, share: { value: 1 }, cLight: { value: raw(l.light) }, cBody: { value: raw(l.body) }, cDeep: { value: raw(l.deep) } },
    vertexShader: 'varying vec2 vAt; varying float vNear; void main(){ vAt=uv; vec4 p=modelViewMatrix*vec4(position,1.); vNear=smoothstep(.4,2.,-p.z); gl_Position=projectionMatrix*p; }',
    fragmentShader: `varying vec2 vAt; varying float vNear; uniform float time,share; uniform vec3 cLight,cBody,cDeep; ${NOISE}
      void main(){
        float v=vAt.y, x=vAt.x*15.+(vn(vec2(vAt.x*4.,v*2.-time*3.))-.5)*2.4*v, line=vn(vec2(x,v*1.1-time*5.)), fine=vn(vec2(x*2.7+9.,v*2.-time*8.));
        float s=smoothstep(.5,.86,line)+.55*smoothstep(.62,.9,fine);
        float a=clamp(s,0.,1.)*pow(1.-v,1.15)*smoothstep(0.,.08,v)*smoothstep(0.,.12,vAt.x)*smoothstep(1.,.88,vAt.x)*vNear*share; if(a<.008) discard;
        gl_FragColor=vec4(mix(cBody,cLight,smoothstep(.55,.95,s)*(1.-v*.6))*a,a*.55);
      }` });
}

/** Frost: teeth of ice along the edge, the longest in the middle, all pointing the way it cuts. */
function iceTeeth(material) {
  const n = 17, teeth = new THREE.InstancedMesh(crystalGeometry(), material, n);
  for (let i = 0; i < n; i += 1) {
    const t = 0.06 + 0.88 * i / (n - 1), p = windbladeSurfacePoint(t, 0.16, 0), before = windbladeSurfacePoint(t - 0.04, 0, 0), after = windbladeSurfacePoint(t + 0.04, 0, 0);
    along.set(-(after.z - before.z), 0, after.x - before.x).normalize(); along.y = (hash(i) - 0.5) * 0.5; along.normalize();
    const long = (0.3 + 0.34 * Math.sin(Math.PI * t)) * (i % 2 ? 0.68 : 1) * (0.85 + 0.3 * hash(i + 4)), wide = long * (0.3 + 0.1 * hash(i + 9));
    place.position.set(p.x, p.y, p.z); place.quaternion.setFromUnitVectors(UP, along); place.rotateY(hash(i + 2) * TAU); place.scale.set(wide, long, wide); place.updateMatrix(); teeth.setMatrixAt(i, place.matrix);
  }
  return teeth;
}

/** The threads of a bolt from end to end of the wave's edge. */
function edgeThreads(tick) {
  const threads = [];
  for (let k = 0; k < 2; k += 1) {
    const points = [];
    for (let i = 0; i <= 9; i += 1) {
      const t = i / 9, p = windbladeSurfacePoint(t, 0.03 + 0.3 * k * hash(tick * 3.7 + i), 0), jag = i % 9 ? 0.1 : 0;
      points.push(new THREE.Vector3(p.x + (hash(tick + i * 7.1 + k * 31) - 0.5) * jag, (hash(tick * 1.7 + i * 3.3 + k * 17) - 0.5) * jag * 1.5, p.z + (hash(tick * 2.3 + i * 5.9 + k * 11) - 0.5) * jag * 1.4));
    }
    threads.push({ points, width: k ? 0.007 : 0.017 });
  }
  // (and forks off it, thrown back the way it came)
  for (let k = 0; k < 4; k += 1) {
    const from = threads[0].points[1 + Math.floor(hash(tick * 1.9 + k * 23) * 8)], points = [from.clone()];
    for (let i = 1; i <= 4; i += 1) points.push(new THREE.Vector3(from.x + (hash(tick + i * 3 + k * 41) - 0.5) * 0.34 * i * 0.6, from.y + (hash(tick * 3 + i * 7 + k * 13) - 0.3) * 0.2 * i * 0.6, from.z - 0.3 * i));
    threads.push({ points, width: 0.008 });
  }
  return threads;
}

/** Everything the wave's infusions put on it: { group, update(clock) }. ice: the Disaster's own crystal material. */
export function dressWave(tiers = {}, ice = null) {
  const group = new THREE.Group(), steps = []; group.name = "the wave's elements";
  const add = (mesh, name, order) => { mesh.name = name; mesh.renderOrder = order; mesh.frustumCulled = false; group.add(mesh); return mesh; };
  const has = (element) => (tiers[element] ?? 0) >= 1, full = (element) => (tiers[element] ?? 0) >= 2;
  if (has('gale')) {
    const stream = add(new THREE.Mesh(maneGeometry([[0.5, 2.7], [0.12, 3.1], [-0.3, 2.5]]), slipstreamMaterial()), 'slipstream', 1);
    stream.material.uniforms.share.value = (full('gale') ? 1 : 0.7) * (has('fire') ? 0.35 : has('frost') || has('steel') || has('lightning') ? 0.7 : 1);
    steps.push((clock) => { stream.material.uniforms.time.value = clock; });
  }
  if (has('steel')) { const m = add(new THREE.Mesh(crescentGeometry(), steelMaterial()), 'forged crescent', 2); m.scale.set(1, full('steel') ? 1.25 : 0.8, full('steel') ? 1 : 0.72); }
  if (has('frost')) { const teeth = add(iceTeeth(ice), 'teeth of ice', 2); const k = (full('frost') ? 1 : 0.86); teeth.scale.set(k, k * (has('fire') ? 0.5 : 1), k); if (has('fire')) teeth.position.z = 0.1; if (has('steel')) teeth.position.z = -0.02; }
  if (has('fire')) {
    const mane = add(new THREE.Mesh(maneGeometry(), maneMaterial()), 'mane of fire', 3);
    mane.scale.set(1, full('fire') ? 1 : 0.7, full('fire') ? 1 : 0.7);
    steps.push((clock) => { mane.material.uniforms.time.value = clock; });
  }
  if (has('lightning')) {
    const bolt = add(new THREE.Mesh(boltStrips(edgeThreads(0)), boltMaterial()), 'bolt along the edge', 4); let struck = 0;
    steps.push((clock) => {
      const tick = Math.floor(clock * 17); bolt.material.uniforms.glow.value = 0.7 + 0.5 * hash(tick);
      if (tick === struck) return; struck = tick; bolt.geometry.dispose(); bolt.geometry = boltStrips(edgeThreads(tick));
    });
  }
  return { group, update: (clock) => { for (const step of steps) step(clock); } };
}

// --- in a trail -----------------------------------------------------------------------------------------------------
let sliver = null;
const sliverGeometry = () => (sliver ??= new THREE.OctahedronGeometry(1, 0).scale(0.075, 0.018, 0.5));
const lengthOf = (points) => points.reduce((sum, p, i) => (i ? sum + Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y, p.z - points[i - 1].z) : 0), 0);
const MOST = 96;

/**
 * A trail's matter, each element's in its own strand (disasterWakeGeometryData.mjs) and all of it running the way the blow
 * went: tongues of fire low and streaming, blades in a shoal, a bolt down the middle with others leaping along it.
 * update(path, points, radius, time, weight 0..1).
 */
export class TrailMatter {
  constructor(tiers = {}, elements = STRANDS.filter((e) => (tiers[e] ?? 0) >= 1)) {
    this.group = new THREE.Group(); this.group.name = "the trail's elements"; this.struck = -1; this.n = elements.length;
    this.slot = Object.fromEntries(elements.map((e, i) => [e, i]));
    const has = (element) => element in this.slot;
    if (has('fire')) {
      this.flames = new Pieces(MOST, FIRE_LOOKS.disaster, 'tongue'); this.smoke = new Pieces(20, FIRE_LOOKS.disaster, 'smoke');
      this.group.add(this.flames.mesh, this.smoke.mesh);
    }
    if (has('steel')) {
      this.blades = new THREE.InstancedMesh(sliverGeometry().clone(), shyOfEye(steelMaterial()), MOST); this.blades.name = 'blades flying in the trail';
      this.blades.frustumCulled = false; this.blades.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(this.blades);
    }
    if (has('lightning')) {
      this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), boltMaterial()); this.bolt.name = 'lightning along the trail'; this.bolt.frustumCulled = false; this.bolt.renderOrder = 4; this.group.add(this.bolt);
    }
  }
  update(path, points, radius, time, weight) {
    const long = lengthOf(points), n = this.n, slice = TAU / n; this.group.visible = weight > 0.005 && long > 0.05;
    if (!this.group.visible) return;
    const spot = (d, angle, r) => {
      const f = wakeSamplePath(path, Math.min(1, d / long)); if (!f) return null;
      const c = Math.cos(angle) * r, s = Math.sin(angle) * r;
      return { x: f.point.x + f.side.x * c + f.above.x * s, y: f.point.y + f.side.y * c + f.above.y * s, z: f.point.z + f.side.z * c + f.above.z * s, frame: f };
    };
    if (this.flames) {
      const f = this.flames, s = this.smoke, size = 0.6 + 0.4 * weight; f.begin(time); s.begin(time);
      for (let i = 0; i < MOST; i += 1) {
        const piece = strandPiece(i, MOST, 6.4 * (0.85 + 0.3 * hash(i + 31)), long, time, hash(i + 17)); if (!piece) continue;
        const k = hash(i + 3), life = 0.72 + 0.28 * Math.sin(time * (5 + 3 * k) + i * 1.9);
        const at = spot(piece.d, strandAngle(this.slot.fire, n, piece.d, time) + (hash(i * 1.7) - 0.5) * slice * 0.8, radius * (0.35 + 0.45 * hash(i + 8))); if (!at) continue;
        const h = (0.62 + 0.72 * k) * size * life * piece.grown;
        f.put(at.x, at.y - h * 0.3, at.z, h * 0.8, h, hash(i * 3.1), Math.min(1, weight * 2.2) * (0.75 + 0.25 * life) * piece.grown);
      }
      for (let i = 0; i < s.capacity; i += 1) {
        const piece = strandPiece(i, s.capacity, 4, long, time, hash(i + 40)); if (!piece) continue;
        const u = (time * 0.6 + hash(i)) % 1, at = spot(piece.d, 0, 0); if (!at) continue;
        const big = 0.4 + 0.7 * u; s.put(at.x, at.y + 0.35 + u * 1.3, at.z, big, big, hash(i + 21), 0.26 * weight * Math.min(1, u / 0.2) * (1 - u) * piece.grown);
      }
      f.end(); s.end();
    }
    if (this.blades) {
      let put = 0;
      for (let i = 0; i < MOST; i += 1) {
        const piece = strandPiece(i, MOST, 9 * (0.9 + 0.2 * hash(i + 41)), long, time, hash(i + 13)); if (!piece) continue;
        const at = spot(piece.d, strandAngle(this.slot.steel, n, piece.d, time) + (hash(i + 5) - 0.5) * slice * 0.95, radius * (0.28 + 0.66 * hash(i + 6))); if (!at) continue;
        const t = at.frame.tangent; along.set(t.x + (hash(i + 1) - 0.5) * 0.3, t.y + (hash(i + 2) - 0.5) * 0.3, t.z + (hash(i + 3) - 0.5) * 0.3).normalize();
        place.position.set(at.x, at.y, at.z); place.quaternion.setFromUnitVectors(AHEAD, along); place.rotateZ(i * 1.3 + time * (3 + 3 * hash(i + 7)));
        place.scale.setScalar(Math.max(1e-4, (0.62 + 0.7 * hash(i + 11)) * Math.min(1, weight * 1.7) * piece.grown)); place.updateMatrix();
        this.blades.setMatrixAt(put, place.matrix); put += 1;
      }
      this.blades.count = put; this.blades.instanceMatrix.needsUpdate = true;
    }
    if (this.bolt) {
      const tick = Math.floor(time * 20); this.bolt.material.uniforms.glow.value = Math.min(1, weight * 1.5) * (0.75 + 0.5 * hash(tick));
      if (tick !== this.struck) {
        this.struck = tick; const threads = [];
        // (one down the middle of it, end to end, and brighter ones leaping along their own strand, each on from the last)
        const thread = (from, to, width, lane) => {
          const count = Math.max(3, Math.min(30, Math.round((to - from) / (lane ? 0.26 : 0.5)))), line = [];
          for (let i = 0; i <= count; i += 1) {
            const d = from + (to - from) * i / count, k = threads.length * 23 + i, jag = i % count ? 1 : 0.3;
            const at = lane ? spot(d, strandAngle(this.slot.lightning, n, d, time) + (hash(tick * 1.3 + k * 4.7) - 0.5) * slice * 0.55 * jag, radius * (0.5 + 0.3 * hash(tick * 2.1 + k * 3.3)))
              : spot(d, hash(tick * 1.3 + k * 4.7) * TAU, radius * 0.3 * jag * hash(tick * 2.1 + k * 3.3));
            if (at) line.push(new THREE.Vector3(at.x, at.y, at.z));
          }
          if (line.length > 1) threads.push({ points: line, width });
        };
        thread(0, long, 0.016, false);
        for (let i = 0; i < 5; i += 1) { const piece = strandPiece(i, 5, 21, long, time, hash(i + 60)); if (piece) thread(Math.max(0, piece.d - 2.6), piece.d, 0.034, true); }
        this.bolt.geometry.dispose(); this.bolt.geometry = boltStrips(threads);
      }
    }
  }
}

// --- round a knight charging it -------------------------------------------------------------------------------------
/** Where each element stands round him, so that five of them fit together: metres out, and up from his feet. */
export const AURA_PLACES = Object.freeze({
  frost: Object.freeze({ out: 1.72, up: 0.1 }), fire: Object.freeze({ out: 1.36, up: 0.02 }), steel: Object.freeze({ out: 0.98, up: 0.98 }), lightning: Object.freeze({ out: 1.2, up: 0.62 }),
});
const FLAMES = 30, SPIKES = 20, WARDS = Object.freeze([0, 7, 12]);
/**
 * The charge's own matter, one ring of it for each element and each in its own place: ice low at the rim turning one way,
 * a crown of fire inside it turning the other, a hoop of lightning at the knee thrown up to the blade, and blades stood on
 * end round the body, which are Steel's ward: they are there while it is. (The wind round it all is the Whirl's.)
 * update({ at, time, level 0..1, progress 0..1, ward 0..1, blade, ground }).
 */
export class ChargeAura {
  constructor(tiers = {}, ice = null) {
    this.group = new THREE.Group(); this.group.name = "the charge's elements"; this.tiers = tiers; this.struck = -1;
    const has = (element) => (tiers[element] ?? 0) >= 1;
    if (has('frost')) { this.spikes = new THREE.InstancedMesh(crystalGeometry().clone(), ice ?? shyOfEye(new THREE.MeshStandardMaterial()), SPIKES); this.spikes.name = 'ring of ice'; }
    if (has('steel')) { this.wards = new THREE.InstancedMesh(sliverGeometry().clone(), shyOfEye(steelMaterial(), 0.7, 1.4), WARDS[tiers.steel]); this.wards.name = 'blades of the ward'; }
    for (const mesh of [this.spikes, this.wards]) if (mesh) { mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(mesh); }
    if (has('fire')) { this.flames = new Pieces(FLAMES, FIRE_LOOKS.disaster, 'tongue'); this.group.add(this.flames.mesh); }
    if (has('lightning')) { this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), boltMaterial()); this.bolt.name = 'hoop of lightning'; this.bolt.frustumCulled = false; this.bolt.renderOrder = 4; this.group.add(this.bolt); }
  }
  update({ at, time, level = 1, steelLevel = level, progress = 1, ward = 1, blade = null }) {
    const full = (element) => (this.tiers[element] >= 2 ? 1 : 0.76), breath = 1 + 0.05 * Math.sin(time * 4.2);
    if (this.spikes) {
      this.spikes.visible = level > 0.01;
      if (this.spikes.visible) {
        const { out, up } = AURA_PLACES.frost;
        for (let i = 0; i < SPIKES; i += 1) {
          const a = TAU * (i + 0.3 * hash(i)) / SPIKES - time * 0.55, long = (0.24 + 0.3 * hash(i + 3)) * full('frost') * level * (0.45 + 0.55 * progress), r = out * (0.94 + 0.1 * hash(i + 6));
          place.position.set(at.x + Math.cos(a) * r, at.y + up + 0.05 * Math.sin(time * 2.1 + i), at.z + Math.sin(a) * r);
          along.set(Math.cos(a), 0.75 + 0.6 * hash(i + 8), Math.sin(a)).normalize(); place.quaternion.setFromUnitVectors(UP, along); place.rotateY(hash(i + 2) * TAU);
          place.scale.set(Math.max(1e-4, long * 0.4), Math.max(1e-4, long), Math.max(1e-4, long * 0.4)); place.updateMatrix(); this.spikes.setMatrixAt(i, place.matrix);
        }
        this.spikes.instanceMatrix.needsUpdate = true;
      }
    }
    if (this.wards) {
      const { out, up } = AURA_PLACES.steel, n = this.wards.count;
      for (let i = 0; i < n; i += 1) {
        const a = TAU * i / n + time * 1.5, r = out * (1.5 - 0.5 * Math.min(1, steelLevel * (0.4 + 0.6 * progress))) * breath, size = Math.max(1e-4, 0.92 * steelLevel * ward);
        place.position.set(at.x + Math.cos(a) * r, at.y + up + 0.06 * Math.sin(time * 3 + i * 2.4), at.z + Math.sin(a) * r);
        // (stood on end, edge outward, leaning a little into the turn)
        along.set(-Math.sin(a) * 0.32, 1, Math.cos(a) * 0.32).normalize(); place.quaternion.setFromUnitVectors(AHEAD, along); place.rotateZ(-a);
        place.scale.set(size * 1.7, size * 1.4, size); place.updateMatrix(); this.wards.setMatrixAt(i, place.matrix);
      }
      this.wards.instanceMatrix.needsUpdate = true; this.wards.visible = ward > 0.01 && steelLevel > 0.01;
    }
    if (this.flames) {
      this.flames.mesh.visible = level > 0.01;
      if (this.flames.mesh.visible) {
        const { out, up } = AURA_PLACES.fire, f = this.flames; f.begin(time);
        for (let i = 0; i < FLAMES; i += 1) {
          const a = TAU * (i + 0.6 * hash(i + 1)) / FLAMES + time * 1.1, life = 0.7 + 0.3 * Math.sin(time * (6 + 3 * hash(i)) + i * 2.3), h = (0.42 + 0.4 * hash(i + 5)) * full('fire') * (0.5 + 0.5 * progress) * level * life, r = out * (0.93 + 0.14 * hash(i + 7));
          f.put(at.x + Math.cos(a) * r, at.y + up, at.z + Math.sin(a) * r, h * 0.78, h, hash(i * 2.7), level * (0.7 + 0.3 * life));
        }
        f.end();
      }
    }
    if (this.bolt) {
      this.bolt.visible = level > 0.01;
      if (this.bolt.visible) {
        const tick = Math.floor(time * 18); this.bolt.material.uniforms.glow.value = level * (0.55 + 0.4 * progress) * (0.7 + 0.5 * hash(tick));
        if (tick !== this.struck) {
          this.struck = tick; const { out, up } = AURA_PLACES.lightning, threads = [], arcs = this.tiers.lightning >= 2 ? 3 : 2;
          const ring = (a, k) => new THREE.Vector3(at.x + Math.cos(a) * out * (0.94 + 0.12 * hash(tick + k * 3.1)), at.y + up + (hash(tick * 1.7 + k * 5.3) - 0.5) * 0.26, at.z + Math.sin(a) * out * (0.94 + 0.12 * hash(tick * 2.3 + k * 7.7)));
          for (let k = 0; k < arcs; k += 1) {
            const from = TAU * (k / arcs + hash(tick + k * 11) * 0.12) + time * 2.4, count = 9;
            threads.push({ width: 0.016, points: Array.from({ length: count + 1 }, (_, i) => ring(from + TAU / arcs * 0.86 * i / count, k * 20 + i)) });
          }
          // (and now and then a stroke of it thrown up from the hoop into the blade)
          if (blade && tick % 3 === 0) {
            const from = ring(hash(tick * 1.1) * TAU, 90), to = blade.grip.clone().lerp(blade.tip, 0.3 + 0.7 * hash(tick)), points = [from];
            for (let i = 1; i < 6; i += 1) points.push(from.clone().lerp(to, i / 6).add(new THREE.Vector3(hash(tick + i) - 0.5, hash(tick + i * 3) - 0.5, hash(tick + i * 7) - 0.5).multiplyScalar(0.24)));
            points.push(to); threads.push({ width: 0.024, points });
          }
          this.bolt.geometry.dispose(); this.bolt.geometry = boltStrips(threads);
        }
      }
    }
  }
  dispose() {
    this.group.removeFromParent(); this.flames?.dispose(); this.bolt?.geometry.dispose(); this.bolt?.material.dispose();
    this.spikes?.geometry.dispose(); this.wards?.geometry.dispose(); this.wards?.material.dispose();
  }
}
