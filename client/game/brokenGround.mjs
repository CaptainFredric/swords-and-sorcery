// Ground that has been struck hard: trenches torn along a rupture's fissures, and the shaken plates of a Disaster's own
// patch. Presentation only. Which way each arm runs, how far, how fast and how long the ground stays torn are the room's
// (shared/src/rupture.mjs, shared/src/oneHitStatus.mjs), and what is drawn lies where it says and goes when it says.
import * as THREE from 'three';
import { LAID_OVER, NOISE, raw } from '../worlds/fireKit.mjs';
import { webReach } from '../../shared/src/rupture.mjs';
import { crackedFrostPattern, frostPatternHash } from './disasterFrostGeometry.mjs';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

const STEP = 0.3;
/** What burns at the bottom of a trench: a Sunder's embers, or the white heat Steel holds in the ground. */
const HEAT = Object.freeze({ ember: { hot: 0xffd79a, glow: 0xff7a26 }, steel: { hot: 0xffffff, glow: 0xa9c6de } });
/** How long torn ground takes to close once its time is up: at once when Steel was holding it open. */
export const CLOSING = Object.freeze({ ember: 0.7, steel: 0.35 });

// one arm's jagged way over the ground. Its jag is its own and the same every time: a slam on the same ground opens the
// same crack again rather than smearing a new one beside it
export function trenchPath(origin, fissure, index = 0) {
  const across = { x: -fissure.dir.z, z: fissure.dir.x }, segments = Math.max(2, Math.round(fissure.length / STEP)), path = [];
  let wander = 0, seed = 0x9e3779b9 ^ (index * 0x85ebca6b);
  const jag = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
  for (let k = 0; k <= segments; k += 1) {
    if (k) wander = Math.max(-0.2, Math.min(0.2, wander + (jag() - 0.5) * 0.16));
    const d = (k / segments) * fissure.length;
    path.push({ d, x: origin.x + fissure.dir.x * d + across.x * wander, z: origin.z + fissure.dir.z * d + across.z * wander });
  }
  return { path, across };
}
// half the width of the split `d` metres along it: wide through the core, pinched to a hairline past it
function halfSplit(d, core, length) {
  if (d <= core) return 0.17 - 0.05 * (d / Math.max(core, 1e-6));
  const thin = 0.034 - 0.018 * ((d - core) / Math.max(length - core, 1e-6));
  return 0.12 + (thin - 0.12) * Math.min(1, (d - core) / 0.5);
}

let turf = null;
// a flap of turf torn up along a trench: its hinge on the far side (x=1), its broken edge standing over the cut (x=0)
function turfGeometry() {
  if (turf) return turf;
  const top = new THREE.Color(0x8a7860), cut = new THREE.Color(0x4a3a2a), at = [], paint = [];
  const p = [[0, 1, -0.42], [0.12, 0.78, 0.5], [1, 0, 0.36], [1, 0, -0.5], [0.05, -0.15, -0.5], [0, -0.15, 0.46]];
  for (const [a, b, c, colour] of [[0, 1, 2, top], [0, 2, 3, top], [0, 4, 5, cut], [0, 5, 1, cut], [0, 3, 4, cut], [1, 5, 2, cut]])
    for (const i of [a, b, c]) { at.push(...p[i]); paint.push(colour.r, colour.g, colour.b); }
  turf = new THREE.BufferGeometry();
  turf.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  turf.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  turf.computeVertexNormals();
  return turf;
}
const turfMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
const place = new THREE.Object3D();

function trenchMaterial(steel) {
  const heat = HEAT[steel ? 'steel' : 'ember'];
  return new THREE.ShaderMaterial({ ...LAID_OVER, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { head: { value: 0 }, time: { value: 0 }, left: { value: 1 }, warm: { value: 1 }, light: { value: 1 }, cHot: { value: raw(heat.hot) }, cGlow: { value: raw(heat.glow) } },
    vertexShader: 'attribute vec4 aRun; attribute float aSide,aSeed; varying vec4 run; varying float side,seed; void main(){ run=aRun; side=aSide; seed=aSeed; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    // run: metres along, half the split there, how far to each side it catches, 1 in the core and 0 beyond it
    fragmentShader: `varying vec4 run; varying float side,seed; uniform float head,time,left,warm,light; uniform vec3 cHot,cGlow; ${NOISE}
      void main(){
        float d=run.x, open=smoothstep(0.,.55,head-d)*smoothstep(0.,.5,left); if(open<=0.) discard;
        float a=abs(side), bank=side<0.?3.:11.;
        float w=run.y*open*(.55+.9*vn(vec2(d*4.6,seed+bank)));
        // earth turned out over the ground either side, in clods, thinning away unevenly
        float reach=w+(.09+.30*vn(vec2(d*1.9,seed+bank+5.)))*mix(.35,1.,run.w)*open;
        float clods=vn(vec2(d*7.,side*9.+seed)), soil=(1.-smoothstep(reach*.45,reach,a+.10*(clods-.5)))*.9;
        vec3 earth=mix(vec3(.17,.12,.08),vec3(.36,.28,.20),clods);
        // the cut: the far wall catches a little light, the bottom none
        float pit=1.-smoothstep(w*.86,w,a), deep=1.-smoothstep(w*.25,w*.95,a);
        vec3 wall=mix(side<0.?vec3(.30,.22,.15):vec3(.12,.085,.06),vec3(.02,.013,.01),deep);
        float cover=max(soil,pit)*min(1.,left*1.6);
        vec3 c=mix(earth,wall,pit)*cover;
        // a pulse runs out along the bottom of it, over and over, for as long as it is held open
        float beat=pow(.5+.5*cos(d*1.7-time*6.2+seed*.3),5.), lit=(.38+.95*beat)*warm*light*open*left;
        float seam=exp(-a*a/max(w*w*.16,1e-5))*mix(.12,1.,run.w);
        float spill=pow(max(0.,1.-a/run.z),2.2)*(.05+.17*beat)*mix(.35,1.,run.w)*warm*light*open*left*smoothstep(.2,.9,d);
        c+=mix(cGlow,cHot,seam*seam*.8)*seam*lit+cGlow*spill;
        gl_FragColor=vec4(c,cover); if(gl_FragColor.a<.004&&dot(c,c)<1e-5) discard;
      }`,
  });
}

/**
 * A rupture's fissures, as one drawing: every arm a trench that opens behind its running head. fissures: [{ dir, length,
 * core }]; lastsSec: how long they stay torn once the last has stopped; steel: Steel's heat in them rather than embers,
 * held (at full until the end, then shut quickly) when `held`.
 */
export class Trenches {
  constructor(origin, fissures, { speed = 8.5, lastsSec = 2.5, width = 0.55, trailWidth = 0.4, steel = false, held = false, density = 1 } = {}) {
    this.group = new THREE.Group(); this.group.name = 'trenches torn along a rupture';
    this.speed = speed; this.held = held; this.longest = Math.max(...fissures.map((f) => f.length), 0);
    this.activeSec = this.longest / speed + lastsSec; this.closing = CLOSING[steel ? 'steel' : 'ember']; this.life = this.activeSec + this.closing;
    const at = [], run = [], side = [], seeds = [], index = [], lips = [];
    fissures.forEach((fissure, n) => {
      const core = Math.min(fissure.length, fissure.core ?? fissure.length), { path, across } = trenchPath(origin, fissure, n), first = at.length / 3;
      path.forEach((p, k) => {
        const half = halfSplit(p.d, core, fissure.length), inCore = clamp01(1 - (p.d - core) / 0.6), catches = width * inCore + trailWidth * (1 - inCore);
        for (const s of [-1, 0, 1]) {
          const w = s * Math.max(catches, half + 0.42);
          at.push(p.x + across.x * w, origin.y + 0.02 + 0.0015 * n, p.z + across.z * w);
          run.push(p.d, half, catches, inCore); side.push(w); seeds.push(n * 7.3 + 1);
        }
        if (!k) return;
        const b = first + k * 3, a = b - 3;
        for (const j of [0, 1]) index.push(a + j, b + j, b + j + 1, a + j, b + j + 1, a + j + 1);
      });
      // turf standing along both lips: close and tall through the core, a few scraps along the crack beyond it
      for (let d = 0.55, i = 0; d < fissure.length - 0.1; i += 1) {
        const inCore = d < core, k = n * 131 + i, p = path[Math.min(path.length - 1, Math.round(d / fissure.length * (path.length - 1)))];
        for (const s of [-1, 1]) {
          const r = hash(k * 2 + s); if (r > (inCore ? 0.86 : 0.5) * density) continue;
          const off = halfSplit(d, core, fissure.length) * (0.8 + 0.3 * hash(k + 5 * s));
          lips.push({ d, x: p.x + across.x * off * s, z: p.z + across.z * off * s, yaw: Math.atan2(-across.z * s, across.x * s) + (hash(k + s) - 0.5) * 0.7,
            out: (inCore ? 0.3 : 0.14) * (0.7 + 0.7 * hash(k + 9 * s)), tall: (inCore ? 0.19 : 0.07) * (0.5 + 0.9 * hash(k + 13 * s)), long: (inCore ? 0.42 : 0.26) * (0.7 + 0.6 * hash(k + 17 * s)) });
        }
        d += inCore ? 0.32 : 0.55;
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 4));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1)); g.setIndex(index);
    this.cut = new THREE.Mesh(g, trenchMaterial(steel)); this.cut.name = 'the cut and the earth turned out of it'; this.cut.renderOrder = 2; this.cut.frustumCulled = false;
    this.lips = lips; this.y = origin.y; this.turf = new THREE.InstancedMesh(turfGeometry(), turfMaterial(), Math.max(1, lips.length));
    this.turf.name = 'turf heaved up along it'; this.turf.frustumCulled = false; this.turf.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.cut, this.turf); this.update(0);
  }
  /** age: seconds since the ground was struck; light: how much of its glow it keeps (another rupture may take it over). */
  update(age, light = 1) {
    const left = clamp01(1 - (age - this.activeSec) / this.closing), head = age * this.speed, u = this.cut.material.uniforms;
    u.head.value = head; u.time.value = age; u.left.value = left; u.light.value = light;
    u.warm.value = this.held ? 1 : 1 - 0.55 * clamp01(age / this.activeSec);
    this.lips.forEach((lip, i) => {
      // up with a jolt as the head goes by, then settled, shaken a little by every pulse, and down as it closes
      const since = age - lip.d / this.speed, up = since <= 0 ? 0 : smooth(since / 0.09) * (1 + 0.7 * Math.exp(-since * 7) * Math.sin(since * 26));
      const beat = Math.pow(0.5 + 0.5 * Math.cos(lip.d * 1.7 - age * 6.2), 5) * (this.held ? 0.3 : 0.14), rise = Math.max(0, up) * (1 + beat) * smooth(left);
      place.position.set(lip.x, this.y, lip.z); place.rotation.set(0, lip.yaw, 0);
      place.scale.set(lip.out, Math.max(1e-4, lip.tall * rise), rise > 0 ? lip.long : 1e-4); place.updateMatrix(); this.turf.setMatrixAt(i, place.matrix);
    });
    this.turf.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.group.removeFromParent(); this.cut.geometry.dispose(); this.cut.material.dispose(); this.turf.material.dispose(); this.turf.dispose(); }
}

const CUT = { most: 180, step: 0.07, half: 0.075, catches: 0.34, stays: 1.6, closes: 0.7 };
/** The furrow a sword's point leaves, dragged along the ground: a trench, made as it goes. */
export class DraggedCut {
  constructor() {
    const g = new THREE.BufferGeometry(), index = []; this.n = 0; this.far = 0; this.ended = null;
    for (const [name, size] of [['position', 3], ['aRun', 4], ['aSide', 1], ['aSeed', 1]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(CUT.most * 3 * size), size).setUsage(THREE.DynamicDrawUsage));
    for (let k = 1; k < CUT.most; k += 1) { const b = k * 3, a = b - 3; for (const j of [0, 1]) index.push(a + j, b + j, b + j + 1, a + j, b + j + 1, a + j + 1); }
    g.setIndex(index); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, trenchMaterial(false)); this.mesh.name = 'the furrow the sword is dragged through'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  /** The point is here now. */
  to(x, y, z, now) {
    this.bornAt ??= now;
    const last = this.last, dx = last ? x - last.x : 0, dz = last ? z - last.z : 0, gone = Math.hypot(dx, dz);
    if (last && (gone < CUT.step || this.n >= CUT.most)) return;
    const { position, aRun, aSide, aSeed } = this.mesh.geometry.attributes, put = (k, p, ax, az) => { for (const s of [-1, 0, 1]) { const i = k * 3 + s + 1, w = s * (CUT.catches + 0.1); position.setXYZ(i, p.x + ax * w, p.y + 0.024, p.z + az * w); aRun.setXYZW(i, p.d, CUT.half, CUT.catches, 1); aSide.setX(i, w); aSeed.setX(i, 5.3); } };
    this.far += gone; const here = { x, y, z, d: this.far }, ax = gone ? dz / gone : 1, az = gone ? -dx / gone : 0;
    if (this.n === 1) put(0, last, ax, az); // (it did not know which way it was going)
    put(this.n, here, ax, az); this.n += 1; this.last = here;
    for (const a of [position, aRun, aSide, aSeed]) a.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, Math.max(0, this.n - 1) * 12);
  }
  end(now) { this.ended ??= now; }
  /** Whether there is any of it left. */
  update(now) {
    const u = this.mesh.material.uniforms, over = this.ended === null ? 0 : now - this.ended, left = clamp01(1 - (over - CUT.stays) / CUT.closes);
    u.head.value = this.far + 0.45; u.time.value = now - (this.bornAt ?? now); u.left.value = left; u.warm.value = 1 - 0.4 * clamp01(over / CUT.stays);
    return left > 0 && over > -1;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

const RINGS = [0.5, 1.25, 2.15, 3.2, 4.4, 5.75, 7.25, 8.9, 10.8], PLATE = 1.35, RIFT = 0.1; // (RIFT: half the breadth of a round crack)
const TAU = 2 * Math.PI, about = (a) => ((a % TAU) + TAU) % TAU;
/**
 * The plates a web breaks into (shared/src/rupture.mjs planWeb): ring outside ring, cut across from crack to crack, every
 * edge jagged and the same for the plate either side of it: [{ rim: [[x, z], ...] (from the middle), far, on }]. The cracks
 * are left open between them. on: 0 at the middle, 1 at its broken edge.
 */
export function webPlates(web, fissures) {
  const reach = (a) => webReach(web, Math.sin(a), Math.cos(a)), arms = [...new Set(fissures.map((f) => Math.round(about(Math.atan2(f.dir.x, f.dir.z)) * 1e4) / 1e4))].sort((a, b) => a - b), plates = [];
  if (!arms.length) return plates;
  const ring = (j, a) => RINGS[j] * (1 + 0.075 * Math.sin(a * 9 + j * 2.1) + 0.05 * Math.sin(a * 17 + j * 4.7));
  arms.forEach((from, n) => {
    const wide = about((arms[(n + 1) % arms.length] ?? from) - from) || TAU;
    for (let j = 0; j + 1 < RINGS.length; j += 1) {
      const cells = Math.max(1, Math.round(wide * (RINGS[j] + RINGS[j + 1]) / 2 / PLATE)), step = wide / cells;
      for (let k = 0; k < cells; k += 1) {
        const seed = n * 57 + j * 13 + k, skew = (i) => (i && i < cells ? (hash(n * 31 + j * 7 + i) - 0.5) * 0.45 * step : 0), a0 = from + step * k + skew(k), a1 = from + step * (k + 1) + skew(k + 1), mid = (a0 + a1) / 2, end = reach(mid);
        if (ring(j, mid) + 0.35 > end) continue;
        const points = [], rimmed = ring(j + 1, mid) >= end;
        for (const [a, side] of [[a0, 1], [mid, 0], [a1, -1]]) points.push([a, ring(j, a) + RIFT, side]);
        for (const [a, side] of [[a1, -1], [mid, 0], [a0, 1]]) points.push([a, Math.max(ring(j, a) + 0.2, Math.min(ring(j + 1, a) - RIFT, reach(a) * (rimmed ? 0.86 + 0.2 * hash(seed + a) : 1))), side]);
        // (drawn in from a crack by the breadth of it, and from the next plate by a finger)
        const rim = points.map(([a, r, side]) => { const inset = side * ((side > 0 ? k === 0 : k === cells - 1) ? 0.27 : 0.05); return [Math.sin(a) * r + Math.cos(a) * inset, Math.cos(a) * r - Math.sin(a) * inset]; });
        plates.push({ rim, far: (ring(j, mid) + Math.min(end, ring(j + 1, mid))) / 2, on: Math.min(1, RINGS[j + 1] / end), seed });
      }
    }
  });
  return plates;
}

/** The end of ground that let people through: seconds it takes to fall in, lies open, and comes up again. */
export const CAVES = Object.freeze({ falls: 1.0, stays: 0.3, rises: 0.7 });
const FEET = 10;
// (a plate under somebody goes down with them, shaking, its sides hot; one that lets go falls straight away from under
// them: drawn smaller and darker, as a thing is that is falling away down there, since there is no down there)
const SINKS = `
        { float sunk=0., fell=0., held=1.; for(int i=0;i<${FEET};i++){ float d=distance(aHub.xz,uFeet[i].xy); if(uFeet[i].w<-.5) held*=smoothstep(.7,1.5,d); else fell=max(fell,uFeet[i].w*(1.-smoothstep(.95,1.7+.5*aKick.x,d))); sunk=max(sunk,uFeet[i].z*(1.-smoothstep(.55,2.1,d))); }
          float cave=clamp((uCave*1.75-aKick.x*.4-.35*(1.-aKick.z/uLongest))/1.,0.,1.); fell=max(fell,cave*cave*held);
          transformed.y-=sunk*(.2+.12*aKick.x); transformed.xz+=vec2(sin(uAge*61.+aKick.x*40.),cos(uAge*53.+aKick.x*70.))*.014*sunk;
          float side=smoothstep(.01,-.2,position.y-aHub.y); vHot=sunk*sunk*(.12+1.5*side)*(1.-fell);
          float small=1./(1.+fell*fell*9.); transformed=mix(aHub,transformed,small); vColor.rgb*=mix(1.,.0,smoothstep(.0,.85,fell)); if(fell>.97) transformed=aHub-vec3(0.,3.,0.); }`;

const webUnder = (steel, pit = false) => { const heat = HEAT[steel ? 'steel' : 'ember']; return new THREE.ShaderMaterial({ ...LAID_OVER, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  uniforms: { head: { value: 0 }, time: { value: 0 }, left: { value: 1 }, warm: { value: 1 }, cHot: { value: raw(heat.hot) }, cGlow: { value: raw(heat.glow) }, ...(pit ? { cave: { value: 0 } } : {}) },
  vertexShader: 'attribute float aOn; varying float on; varying vec2 at; void main(){ on=aOn; at=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  // the dark under the plates, and the heat in it, going outward in slow beats and dying as it cools
  fragmentShader: `varying float on; varying vec2 at; ${pit ? 'uniform float cave;' : 'const float cave=0.;'} uniform float head,time,left,warm; uniform vec3 cHot,cGlow; ${NOISE}
    void main(){ float d=length(at), n=vn(at*2.6), open=smoothstep(0.,.6,head-d)*left; if(open<=0.) discard;
      float cover=(1.-smoothstep(.78,1.,on+.22*(n-.5)))*open, beat=pow(.5+.5*cos(d*1.7-time*4.2),4.);
      float lit=(.62+.6*beat)*(.45+.8*n)*warm*(1.-.55*on);
      vec3 c=mix(vec3(.05,.03,.02),vec3(.14,.1,.07),n)*cover+mix(cGlow,cHot,.35*beat)*lit*cover;
      // (fallen in: black, and hot only round the edge of it)
      float edge=smoothstep(.62,.9,on+.2*(n-.5)); c=mix(c,(vec3(.006,.004,.008)+cGlow*edge*.35*n)*cover,cave);
      gl_FragColor=vec4(c,cover*.96); }` }); };

/** The ground broken between a great Sunder's cracks: plates heaved up ring by ring as the breaking runs out, some of
 * them stood on edge, over the glow of what is under them; and it settles, cools and closes when the cracks do.
 * pit: ground that will not bear everyone (greatSunder.mjs abyss): plates sink and glow under whoever is too long on them
 * (tread), drop away under whoever is let through (letGo), and at the end of it (close, or its own time) all fall in, but
 * for those somebody still stands on, and come up again whole. */
export class WebbedGround {
  /** web, fissures: as the room gives them; floor(x, z): how high the ground is there. */
  constructor(origin, web, fissures, { speed = 11, lastsSec = 2.5, steel = false, floor = null, pit = false } = {}) {
    this.group = new THREE.Group(); this.group.name = 'the ground broken between the cracks';
    this.group.position.set(origin.x, origin.y, origin.z); this.speed = speed;
    this.longest = Math.max(...web.reach, ...fissures.map((f) => f.length)); this.activeSec = this.longest / speed + lastsSec; this.closing = CLOSING.ember; this.caves = pit ? CAVES.falls + CAVES.stays + CAVES.rises : 0; this.life = this.activeSec + this.caves + this.closing; this.pit = pit; this.gone = [];
    const high = (x, z) => { const y = floor?.(origin.x + x, origin.z + z); return Number.isFinite(y) && Math.abs(y - origin.y) < 1.2 ? y - origin.y : 0; };
    const at = [], paint = [], hub = [], kick = [], tones = [0x8b7a63, 0x786a57, 0x8f8574, 0x6d5d49, 0x7d7264].map((hex) => new THREE.Color(hex)), cut = new THREE.Color(0x3c2f22), tone = new THREE.Color();
    this.plates = webPlates(web, fissures);
    for (const { rim, far, on, seed } of this.plates) {
      const mid = rim.reduce((m, p) => [m[0] + p[0] / rim.length, m[1] + p[1] / rim.length], [0, 0]), y = high(...mid), r = hash(seed + 3), stood = hash(seed + 11) > 0.84 && far > 1.8 ? 1 : 0, colour = tones[Math.floor(hash(seed + 7) * 5)];
      const put = (p, h, c, dark) => { tone.copy(c).multiplyScalar(dark); at.push(p[0], y + h, p[1]); paint.push(tone.r, tone.g, tone.b); hub.push(mid[0], y, mid[1]); kick.push(r, on, far, stood); };
      rim.forEach((a, i) => { const b = rim[(i + 1) % rim.length], v = 0.85 + 0.3 * hash(seed * 3 + i);
        put(mid, 0.05, colour, 1); put(a, 0, colour, v); put(b, 0, colour, v);
        put(a, 0, cut, 1); put(a, -0.26, cut, 0.4); put(b, -0.26, cut, 0.4); put(a, 0, cut, 1); put(b, -0.26, cut, 0.4); put(b, 0, cut, 1); });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3)); g.setAttribute('aHub', new THREE.Float32BufferAttribute(hub, 3)); g.setAttribute('aKick', new THREE.Float32BufferAttribute(kick, 4));
    if (at.length) g.computeVertexNormals();
    this.uniforms = { uAge: { value: 0 }, uSpeed: { value: speed }, uLeft: { value: 1 }, ...(pit ? { uCave: { value: 0 }, uLongest: { value: this.longest }, uFeet: { value: Array.from({ length: FEET }, () => new THREE.Vector4(0, 0, 0, 0)) } } : {}) };
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = `attribute vec3 aHub; attribute vec4 aKick; uniform float uAge,uSpeed,uLeft;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        { float since=uAge-aKick.z/uSpeed, up=smoothstep(0.,.1,since), jolt=1.+1.3*exp(-max(0.,since)*6.)*cos(max(0.,since)*19.), s=aKick.x*6.2832, here=up*uLeft;
          vec3 off=position-aHub; vec2 away=normalize(aHub.xz+vec2(1e-4)), lean=vec2(cos(s*3.),sin(s*3.))*(.05+.09*aKick.x)-away*(.1*aKick.y+aKick.w*(.42+.3*aKick.x));
          off.y+=(-dot(off.xz,lean)+.04+.07*aKick.x+.12*aKick.w+.05*aKick.y)*jolt;
          transformed=aHub+off*here-vec3(0.,(1.-here)*.3,0.); if(since<=0.||uLeft<=0.) transformed=aHub-vec3(0.,3.,0.); }${pit ? SINKS : ''}`);
      if (!pit) return;
      shader.vertexShader = `uniform float uCave,uLongest; uniform vec4 uFeet[${FEET}]; varying float vHot;\n${shader.vertexShader}`;
      shader.fragmentShader = `varying float vHot;\n${shader.fragmentShader}`.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.,.3,.05)*vHot;');
    };
    material.customProgramCacheKey = () => (pit ? 'webbed-ground-pit' : 'webbed-ground');
    this.mesh = new THREE.Mesh(g, material); this.mesh.name = 'plates of it'; this.mesh.receiveShadow = true;
    // under them
    const u = [], on = [], N = web.reach.length, corner = (i, k) => { const a = web.from - (i * TAU) / N, r = Math.min(web.reach[i % N], (web.reach[(i + 1) % N] + web.reach[(i + N - 1) % N]) / 2 + 0.6) * k; const x = Math.sin(a) * r, z = Math.cos(a) * r; u.push(x, high(x, z) + 0.012, z); on.push(k); };
    for (let i = 0; i < N; i += 1) for (let k = 0; k < 4; k += 1) { const a = k / 4, b = (k + 1) / 4; corner(i, a); corner(i, b); corner(i + 1, b); corner(i, a); corner(i + 1, b); corner(i + 1, a); }
    const under = new THREE.BufferGeometry(); under.setAttribute('position', new THREE.Float32BufferAttribute(u, 3)); under.setAttribute('aOn', new THREE.Float32BufferAttribute(on, 1));
    this.under = new THREE.Mesh(under, webUnder(steel, pit)); this.under.material.side = THREE.DoubleSide; this.under.name = 'the dark under them'; this.under.renderOrder = 1;
    for (const mesh of [this.mesh, this.under]) mesh.frustumCulled = false;
    this.group.add(this.under, this.mesh); this.update(0);
  }
  /** Who is on it: [{ x, z, sink (0..1: how much of what it will bear they have used), stands (it is held up under them as the rest falls) }]. */
  tread(feet) { this.feet = feet; }
  /** It has let somebody through at x, z. */
  letGo(x, z) { this.gone.push({ x, z, at: this.age ?? 0 }); }
  /** Its time is up, whatever it was to have been. */
  close() { this.activeSec = Math.min(this.activeSec, this.age ?? 0); }
  #sinks(age) {
    const o = this.group.position, since = age - this.activeSec, { falls, stays, rises } = CAVES, list = this.uniforms.uFeet.value, cave = since <= 0 ? 0 : since < falls + stays ? clamp01(since / falls) : 1 - clamp01((since - falls - stays) / rises);
    this.gone = this.gone.filter((g) => age - g.at < 2.4);
    const all = [...this.gone.map((g) => ({ ...g, fall: smooth((age - g.at) / 0.4) * (1 - smooth((age - g.at - 1.45) / 0.8)) })), ...(this.feet ?? []).map((f) => ({ ...f, fall: f.stands ? -1 : 0 }))];
    list.forEach((v, i) => { const f = all[i]; if (f) v.set(f.x - o.x, f.z - o.z, f.sink ?? 0, f.fall); else v.set(0, 0, 0, 0); });
    this.uniforms.uCave.value = cave; this.under.material.uniforms.cave.value = smooth(cave * 1.6);
  }
  update(age) {
    this.age = age; if (this.pit) this.#sinks(age);
    const left = smooth(1 - (age - this.activeSec - this.caves) / this.closing), u = this.under.material.uniforms;
    Object.assign(this.uniforms.uAge, { value: age }); this.uniforms.uLeft.value = left;
    u.head.value = age * this.speed; u.time.value = age; u.left.value = left; u.warm.value = 1 - 0.65 * clamp01(age / this.activeSec);
  }
  dispose() { this.group.removeFromParent(); for (const mesh of [this.mesh, this.under]) { mesh.geometry.dispose(); mesh.material.dispose(); } }
}

/**
 * The patch a Disaster leaves: the ground broken into plates that rock and shiver on nothing, dished toward the blow and
 * heaved up in a ragged rim exactly where the patch ends. It is still level to stand on: only the look of it moves.
 * warp(x, z): the round patch bent to the room's own footprint.
 */
export class BrokenPlates {
  constructor({ radius, id = 'ground', count = 46, warp = (x, z) => ({ x, z }) }) {
    const { plates } = crackedFrostPattern(radius, id, count), at = [], paint = [], hub = [], kick = [], heat = [], tones = [0x8b7a63, 0x7b6a54, 0x94836c, 0x6d5d49, 0x827159], tone = new THREE.Color();
    const seed0 = frostPatternHash(id) % 977;
    plates.forEach((plate, n) => {
      const middle = warp(plate.center.x, plate.center.z), rim = plate.vertices.map((v) => warp(v.x, v.z)), seed = hash(n + seed0), out = plate.radial;
      const put = (p, y, dark, hot) => { heat.push(hot); tone.setHex(tones[plate.tint % 5]).multiplyScalar(dark); at.push(p.x, y, p.z); paint.push(tone.r, tone.g, tone.b); hub.push(middle.x, middle.z); kick.push(seed, out); };
      rim.forEach((a, i) => {
        const b = rim[(i + 1) % rim.length];
        put(a, -0.11, 0.3, 1); put(b, -0.11, 0.3, 1); put(b, 0, 0.42, 0.62); put(a, -0.11, 0.3, 1); put(b, 0, 0.42, 0.62); put(a, 0, 0.42, 0.62);
      });
      rim.forEach((a, i) => { const b = rim[(i + 1) % rim.length]; put(middle, 0, 1, 0); put(b, 0, 0.94, 0.42); put(a, 0, 0.94, 0.42); });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
    g.setAttribute('aHub', new THREE.Float32BufferAttribute(hub, 2)); g.setAttribute('aKick', new THREE.Float32BufferAttribute(kick, 2)); g.setAttribute('aHeat', new THREE.Float32BufferAttribute(heat, 1)); g.computeVertexNormals();
    this.uniforms = { uTime: { value: 0 }, uShake: { value: 1 }, uHeave: { value: 0 }, uHeat: { value: 0 } };
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      // (on fire: charred on top, and lit from under, its broken edges the hottest)
      shader.fragmentShader = `uniform float uHeat,uTime; varying float vHeat; varying vec3 vSpot; ${NOISE}\n${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb*=mix(1.,.3+.3*vn(vSpot.xz*3.),min(1.,uHeat*1.6));`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float ember=smoothstep(.5,.75,vn(vSpot.xz*2.3+7.))*smoothstep(.66,.86,vn(vSpot.xz*17.)*.55+vn(vSpot.xz*31.)*.45)*.55, h=clamp(vHeat*vHeat*1.15+ember*(1.-vHeat),0.,1.)*uHeat*(.78+.22*sin(uTime*3.1+vSpot.x*2.3+vSpot.z*1.7));
          totalEmissiveRadiance+=mix(vec3(.8,.05,.005),vec3(1.,.27,.02),h)*h*1.7; }`);
      shader.vertexShader = `attribute vec2 aHub,aKick; attribute float aHeat; varying float vHeat; varying vec3 vSpot; uniform float uTime,uShake,uHeave;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        vHeat=aHeat; vSpot=position;
        { vec2 off=position.xz-aHub, away=normalize(aHub+vec2(1e-4)); float s=aKick.x*6.2832, rim=aKick.y*aKick.y*aKick.y;
          // each leans its own way, the outer ones up and back from the blow; and none of them is quite still
          vec2 lean=vec2(cos(s*3.),sin(s*3.))*.07-away*rim*(.16+.42*aKick.x);
          lean+=vec2(sin(uTime*(17.+5.*aKick.x)+s),cos(uTime*(21.-6.*aKick.x)+s*2.))*.055*uShake;
          transformed.y+=.045+uHeave*(rim*(.08+.17*aKick.x)-dot(off,lean)+(.012+.03*aKick.x)*uShake*sin(uTime*(13.+9.*aKick.x)+s*4.)); }`);
    };
    material.customProgramCacheKey = () => 'broken-plates';
    this.mesh = new THREE.Mesh(g, material); this.mesh.name = 'shaken-ground-plates'; this.mesh.frustumCulled = false; this.mesh.renderOrder = -1;
  }
  /** age: seconds since the blow; strength: what is left of the patch (the room's own figure); heat: how hot the fire under it is, 0..1. */
  update(age, strength, heat = 0) {
    this.uniforms.uHeat.value = heat; this.uniforms.uTime.value = age; this.uniforms.uHeave.value = smooth(age / 0.1) * (1 + 0.8 * Math.exp(-age * 6) * Math.cos(age * 20)) * Math.sqrt(strength);
    // shaking hard from the blow, then in tremors that come and go and weaken with the patch
    this.uniforms.uShake.value = strength * (0.35 + 0.9 * Math.exp(-age * 2.4) + 0.4 * Math.max(0, Math.sin(age * 5.1)) ** 3);
    this.mesh.material.opacity = 0.86 * Math.min(1, strength * 2.2);
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** One of each, never seen, so the first blow of a match does not stop to build their shaders. */
export function warmBrokenGround() {
  const group = new THREE.Group(), arm = [{ dir: { x: 1, z: 0 }, length: 1, core: 0.7 }], at = { x: 0, y: 0, z: 0 };
  const parts = [new Trenches(at, arm), new BrokenPlates({ radius: 1, count: 12 }), new WebbedGround(at, { from: 0, reach: Array(40).fill(2) }, arm)];
  group.add(parts[0].group, parts[1].mesh, parts[2].group);
  return { group, dispose: () => { for (const part of parts) part.dispose(); } };
}
