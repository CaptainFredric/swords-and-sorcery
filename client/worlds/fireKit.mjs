// The fire kit: flames, billows, smoke and burning ground, drawn from one set of small shaders and told apart by their
// LOOK. Each fire in the game burns its own way: a Valkyrie's gold and rose, a razed pasture's low yellow grass fire
// under black smoke, Infucision's green-tipped physic, a core's molten red. Presentation only: where a fire is, how wide
// and for how long are the host's.
import * as THREE from 'three';
import { FIRE_LOOKS } from './fireLooks.mjs';

export { FIRE_LOOKS };

const TAU = Math.PI * 2, GOLDEN = 2.399963;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// (colours as they are meant to reach the screen: these shaders write it directly, as the game's other effects do)
export const raw = (hex) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);
export const NOISE = `
  float h21(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ return .6*vn(p)+.28*vn(p*2.1+7.)+.12*vn(p*4.3+13.); }
`;
// what is drawn covers what is behind it by `cover` (0: pure light, 1: solid), so fire reads against a bright sky
export const LAID_OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide };

// Pieces of fire or smoke, each turned to the eye. iAt: where; iForm: width, height, seed, heat (1 fresh, 0 gone).
const PIECE_VERTEX = `
  attribute vec3 iAt; attribute vec4 iForm;
  uniform float upright;
  varying vec2 vUv; varying float vSeed, vHeat;
  void main(){
    vUv=uv; vSeed=iForm.z; vHeat=iForm.w;
    vec3 at=(modelMatrix*vec4(iAt,1.)).xyz;
    vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
    vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
    if(upright>.5){ right=normalize(vec3(right.x,0.,right.z)+vec3(1e-5,0.,0.)); up=normalize(mix(vec3(0.,1.,0.),up,.18)); }
    vec3 p=at+right*(uv.x-.5)*iForm.x+up*(upright>.5?uv.y:uv.y-.5)*iForm.y;
    vec4 eye=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*eye;
    // (a billow's lower half counts as nearer than it is, so the ground does not cut it off in a straight line)
    if(upright<.5){ vec4 near_=projectionMatrix*(eye+vec4(0.,0.,min(iForm.y*1.5*max(0.,.62-uv.y),-eye.z*.35),0.)); gl_Position.z=near_.z/near_.w*gl_Position.w; }
  }
`;
const FLAME_FRAGMENT = `
  varying vec2 vUv; varying float vSeed, vHeat;
  uniform float time, upright, cover, fade;
  uniform vec3 cCore, cMid, cEdge;
  ${NOISE}
  void main(){
    if(vHeat<=.001) discard;
    vec2 p=vec2(vUv.x-.5,vUv.y); float f;
    if(upright>.5){
      // a tongue: broad at its foot, licking to a point, its sides eaten by rising air
      float n=fbm(vec2(p.x*3.4+vSeed*17.,p.y*1.7-time*1.9-vSeed*5.));
      p.x+=(n-.5)*.75*p.y+.1*sin(time*3.1+vSeed*40.+p.y*4.)*p.y;
      // (several fingers to each, of uneven height, parting as they rise)
      float fingers=vn(vec2(p.x*8.5+vSeed*53.,p.y*1.3-time*1.25+vSeed*9.));
      float w=.47*pow(max(0.,1.-p.y),.6);
      f=.95-abs(p.x)/max(w,.004)*.62+(n-.5)*.9-(1.-fingers)*p.y*1.75-p.y*.5-(1.-vHeat)*.9;
    } else {
      // a billow: round, rolling, eaten from within as it cools
      vec2 q=(vUv-.5)*2.; float r=length(q), n=fbm(q*1.7+vec2(vSeed*31.,vSeed*13.-time*.7));
      f=1.12-r*1.12+(n-.5)*1.15-(1.-vHeat)*1.25;
      f-=2.2*smoothstep(.8,1.,r); // (round to the last: never cut square by the edge of its own piece)
    }
    float body=smoothstep(0.,mix(.14,.3,upright),f);
    if(upright>.5) body*=smoothstep(-.02,.2,vUv.y); // (no hard foot: it rises out of the ground's own glow)
    if(body<.01) discard;
    vec3 c=mix(cEdge,cMid,smoothstep(.06,.42,f));
    c=mix(c,cCore,smoothstep(mix(.5,.42,upright),1.02,f)*mix(.35,1.,vHeat)*(upright>.5?1.-.8*vUv.y:1.));
    float a=body*fade*min(1.,vHeat*3.);
    gl_FragColor=vec4(c*a,a*cover);
  }
`;
const SMOKE_FRAGMENT = `
  varying vec2 vUv; varying float vSeed, vHeat;
  uniform float time, fade; uniform vec3 cCore, cEdge;
  ${NOISE}
  void main(){
    vec2 q=(vUv-.5)*2.; float n=fbm(q*1.5+vec2(vSeed*29.,vSeed*11.-time*.22));
    float a=smoothstep(0.,.62,1.-length(q)+(n-.5)*.75)*vHeat*fade;
    if(a<.006) discard;
    vec3 c=mix(cEdge,cCore,clamp(n*.75+.35*(.5+q.y*.5),0.,1.));
    gl_FragColor=vec4(c*a,a);
  }
`;
let quad = null;
/** A pool of `capacity` pieces of fire (upright tongues, or round billows) or smoke, one draw call. */
export class Pieces {
  constructor(capacity, look, kind = 'tongue') {
    quad ??= new THREE.PlaneGeometry(1, 1);
    const g = this.geometry = new THREE.InstancedBufferGeometry();
    g.setIndex(quad.index); g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.form = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iAt', this.at); g.setAttribute('iForm', this.form); g.instanceCount = 0;
    const smoke = kind === 'smoke', colors = smoke ? [look.smoke[1], look.smoke[1], look.smoke[0]] : [look.core, look.mid, look.edge];
    this.material = new THREE.ShaderMaterial({ ...LAID_OVER, vertexShader: PIECE_VERTEX, fragmentShader: smoke ? SMOKE_FRAGMENT : FLAME_FRAGMENT,
      uniforms: { time: { value: 0 }, fade: { value: 1 }, upright: { value: kind === 'tongue' ? 1 : 0 }, cover: { value: look.cover ?? 0.7 },
        cCore: { value: raw(colors[0]) }, cMid: { value: raw(colors[1]) }, cEdge: { value: raw(colors[2]) } } });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = smoke ? 6 : 5;
    this.capacity = capacity; this.count = 0;
  }
  begin(time) { this.material.uniforms.time.value = time; this.count = 0; }
  put(x, y, z, w, h, seed, heat) {
    if (this.count >= this.capacity || !(heat > 0.002)) return;
    this.at.setXYZ(this.count, x, y, z); this.form.setXYZW(this.count, w, h, seed, heat); this.count += 1;
  }
  end() { this.geometry.instanceCount = this.count; this.at.needsUpdate = this.form.needsUpdate = true; this.mesh.visible = this.count > 0; }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}

// Ground under a fire: charred, embers breathing in it, burning along its rim, which stands exactly at `radius`.
const GROUND_FRAGMENT = `
  varying vec2 vUv;
  uniform float time, fade, heat, spread, seed, pulse; uniform vec3 cMid, cEdge, cChar;
  ${NOISE}
  void main(){
    vec2 q=(vUv-.5)*2.; float r=length(q);
    if(r>1.) discard;
    float n=fbm(q*4.5+seed*9.), fine=fbm(q*13.+seed*3.);
    // (the fire running outward as it takes: nothing is burnt yet beyond its front)
    float front=spread>=1.?1.:spread+(n-.5)*.16;
    float burnt=smoothstep(front+.01,front-.05,r);
    float char_=burnt*(.5+.38*n)*(1.-smoothstep(.93,1.,r)*.55);
    float breath=.65+.35*sin(time*2.3+n*22.);
    float embers=smoothstep(.56,.78,fine+.22*n)*breath*heat*(.9-.35*r)*burnt;
    float rim=smoothstep(.93,.985,r)*(1.-smoothstep(.992,1.,r))*(.55+.45*vn(q*9.+vec2(time*1.3,-time)))*(spread>=1.?1.:0.);
    float run=spread<1.?smoothstep(.13,.0,abs(r-front))*1.4:0.;
    float light=(embers*.85+rim*(.35+.65*heat)+run)*(1.+pulse)*fade;
    vec3 glow=mix(cEdge,cMid,clamp(rim+run+embers*.6,0.,1.));
    float a=char_*fade;
    gl_FragColor=vec4(cChar*a+glow*light,a);
  }
`;
const FLAT_VERTEX = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
let flat = null;
const lying = () => (flat ??= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2));

// Ground with nothing left on it to burn: (x, y, z) => true there, and no flame of any ground fire stands on it.
let barren = null;
export const setBarrenGround = (fn) => { barren = fn; };
export const barrenGround = () => barren;

/** A patch of ground on fire. update() each frame; the host's own radius and time left drive it. */
export class GroundFire {
  constructor(look = 'valkyrie', { density = 1, seed = 0, scorch = true, wall = 0 } = {}) {
    const l = this.look = FIRE_LOOKS[look]; this.seed = seed; this.wall = wall;
    this.group = new THREE.Group();
    this.ground = new THREE.Mesh(lying(), new THREE.ShaderMaterial({ ...LAID_OVER, vertexShader: FLAT_VERTEX, fragmentShader: GROUND_FRAGMENT,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { time: { value: 0 }, fade: { value: 1 }, heat: { value: 1 }, spread: { value: 1 }, seed: { value: seed }, pulse: { value: 0 },
        cMid: { value: raw(l.mid) }, cEdge: { value: raw(l.edge) }, cChar: { value: raw(l.char) } } }));
    this.ground.renderOrder = 1; this.ground.position.y = 0.02;
    this.flames = new Pieces(Math.round(l.tongues * density), l, 'tongue');
    this.smoke = new Pieces(Math.round(l.puffs * density), l, 'smoke');
    if (scorch) this.group.add(this.ground);
    this.group.add(this.flames.mesh, this.smoke.mesh);
  }
  /** wall (given to the constructor): the share of the tongues that stand shoulder to shoulder along the rim; the rest
   *  then gather into bonfires. reach: how far it burns each way, (x, z) => metres, where it is no circle.
   *  age: seconds burning; left: 1 (just lit) to 0 (out); spread: how far the fire has run (0..1); pulse: a tick due. */
  update({ radius, age, left = 1, spread = 1, pulse = 0, reach = null }) {
    const l = this.look, out = smooth(left / 0.16), strength = 0.45 + 0.55 * left, u = this.ground.material.uniforms;
    this.ground.scale.set(radius, 1, radius);
    u.time.value = age; u.fade.value = out; u.heat.value = strength; u.spread.value = spread; u.pulse.value = pulse;
    const f = this.flames, n = f.capacity, o = this.group.position; f.begin(age);
    for (let i = 0; i < n; i++) {
      // (thicker toward the rim, where there is still something to burn; the heart of it burns down first)
      const standing = Math.round(n * this.wall), inWall = i < standing, clump = this.wall && !inWall ? Math.floor((i - standing) / 6) : -1;
      const share = inWall ? 1 : Math.sqrt((i - standing + 0.5) / (n - standing)), r = inWall ? 0.95 - 0.05 * hash(i * 2.3) : share * (this.wall ? 0.82 : 0.9);
      const lit = smooth((spread - r) / 0.12 + (spread >= 1 ? 1 : 0));
      const alive = clamp01((left * 1.25 - (1 - share) * 0.75) * 2.2);
      const flick = 0.78 + 0.22 * Math.sin(age * (5 + (i % 5)) + i * 1.7);
      // (a bonfire: six tongues close about one spot, the first of them the tallest)
      const first = clump >= 0 && (i - standing) % 6 === 0;
      const size = (inWall ? 0.5 + 0.38 * hash(i + this.seed) : clump >= 0 ? (first ? 1.25 : 0.5) + 0.4 * hash(i + this.seed) : 0.7 + 0.6 * hash(i + this.seed)) * lit * (0.45 + 0.55 * alive);
      const a = inWall ? (i + 0.6 * hash(i)) / standing * TAU : clump >= 0 ? clump * GOLDEN + (first ? 0 : (hash(i * 7.7) - 0.5) * 0.42) + this.seed : i * GOLDEN + this.seed;
      const R = reach ? reach(Math.sin(a), Math.cos(a)) : radius;
      if (barren?.(o.x + Math.sin(a) * r * R, o.y, o.z + Math.cos(a) * r * R)) continue;
      f.put(Math.sin(a) * r * R, -0.04, Math.cos(a) * r * R, l.width * size * (1 + 0.12 * Math.sin(age * 4 + i)), l.height * size * flick * (1 + 0.35 * pulse), hash(i * 3.1 + this.seed), out * (0.35 + 0.65 * alive) * lit);
    }
    f.end();
    const s = this.smoke; s.begin(age);
    for (let i = 0; i < s.capacity; i++) {
      const rate = l.rise / (1.6 + radius * 0.35), phase = (age * rate + i / s.capacity) % 1, born = age - phase / rate;
      if (born < 0) continue;
      const a = i * GOLDEN + Math.floor(age * rate + i / s.capacity) * 1.9, r = radius * (0.15 + 0.7 * hash(i * 5.3 + this.seed));
      const lean = phase * phase * radius * 0.4, big = l.puff * (0.45 + phase * 1.35);
      s.put(Math.sin(a) * r + lean, 0.4 + phase * (1.6 + radius * 0.55), Math.cos(a) * r + lean * 0.3, big, big, hash(i + 9), l.smokiness * Math.min(1, phase / 0.16) * (1 - phase) ** 1.2 * strength * out);
    }
    s.end();
  }
  dispose() { this.group.removeFromParent(); this.ground.material.dispose(); this.flames.dispose(); this.smoke.dispose(); }
}

/** Fire on something that is not the ground: a burning knight, a failing machine. Licks of it break out all over a
 *  column (`height`, `radius`), climb, and go; smoke comes off the top. */
export class BodyFire {
  constructor(look = 'fireball', { tongues = 16, puffs = 5 } = {}) {
    this.look = FIRE_LOOKS[look];
    this.group = new THREE.Group();
    this.flames = new Pieces(tongues, this.look, 'tongue');
    this.smoke = new Pieces(puffs, this.look, 'smoke');
    this.group.add(this.flames.mesh, this.smoke.mesh);
  }
  update({ age, level = 1, height = 1.5, radius = 0.3, size = 0.6 }) {
    const f = this.flames, s = this.smoke; f.begin(age); s.begin(age);
    for (let i = 0; i < f.capacity; i++) {
      const rate = 1.5 + 0.9 * hash(i + 7), turn = age * rate + hash(i * 2.7), phase = turn % 1, life = Math.sin(Math.PI * phase) ** 0.6;
      // (each time it breaks out somewhere else, oftener low than high)
      const seat = i + Math.floor(turn) * 13.7, a = seat * GOLDEN, r = radius * (0.55 + 0.45 * hash(seat + 3)), up = hash(seat * 1.9) ** 1.5;
      const big = size * (0.7 + 0.6 * hash(seat + 11)) * life * (0.6 + 0.4 * level) * (1 - 0.35 * up);
      f.put(Math.sin(a) * r, (up + phase * 0.16) * height, Math.cos(a) * r, big * 0.62, big, hash(seat), level * (0.55 + 0.45 * life));
    }
    for (let i = 0; i < s.capacity; i++) {
      const phase = (age * 0.8 + i / s.capacity) % 1, a = i * GOLDEN + Math.floor(age * 0.8 + i / s.capacity) * 2.3, big = size * (0.5 + 1.1 * phase);
      s.put(Math.sin(a) * radius * (0.6 + phase), height * (0.75 + 0.75 * phase), Math.cos(a) * radius * (0.6 + phase), big, big, hash(i + 21), 0.6 * this.look.smokiness * level * Math.min(1, phase / 0.2) * (1 - phase));
    }
    f.end(); s.end();
  }
  dispose() { this.group.removeFromParent(); this.flames.dispose(); this.smoke.dispose(); }
}

const _way = new THREE.Vector3(), _side = new THREE.Vector3(), _over = new THREE.Vector3();
/** A steady blast of fire out of a vent (`from`) along `way`: hottest and tightest where it leaves, widening as it goes,
 *  and where it meets the ground (`reach` metres off, if `lands`) it rolls outward over it. */
export class Exhaust {
  constructor(look = 'exhaust', { density = 1, splash = true } = {}) {
    this.look = FIRE_LOOKS[look];
    this.group = new THREE.Group();
    this.stream = new Pieces(Math.max(14, Math.round(54 * density)), this.look, 'billow');
    this.heart = new Pieces(Math.max(5, Math.round(12 * density)), { ...this.look, mid: 0x9cc4ff, edge: 0x4f78e6, cover: 0.35 }, 'billow');
    this.roll = splash ? new Pieces(Math.max(10, Math.round(34 * density)), this.look, 'billow') : null;
    this.smoke = splash ? new Pieces(Math.max(4, Math.round(12 * density)), this.look, 'smoke') : null;
    for (const p of this.#all()) this.group.add(p.mesh);
  }
  #all() { return [this.stream, this.heart, this.roll, this.smoke].filter(Boolean); }
  /** width: the vent's own radius; spread: metres wider per metre along; splash: how far it rolls over the ground. */
  update({ age, level = 1, from, way, reach, lands = true, width = 0.45, spread = 0.26, splash = 2.4 }) {
    _way.set(way.x, way.y, way.z).normalize();
    _side.set(0, 0, 1).cross(_way); if (_side.lengthSq() < 1e-4) _side.set(1, 0, 0); _side.normalize(); _over.crossVectors(_way, _side);
    for (const p of this.#all()) p.begin(age);
    const speed = 15, n = this.stream.capacity, turns = speed / Math.max(1, reach);
    for (let i = 0; i < n; i++) {
      const at = age * turns + i / n, u = at % 1, k = hash(i + Math.floor(at) * 7.7), a = i * GOLDEN + k * 3, d = u * reach;
      const wide = width + spread * d, off = wide * 0.62 * Math.sqrt(k), big = wide * (1.25 + 0.5 * hash(i + 5));
      const cos = Math.cos(a) * off, sin = Math.sin(a) * off;
      this.stream.put(from.x + _way.x * d + _side.x * cos + _over.x * sin, from.y + _way.y * d + _side.y * cos + _over.y * sin,
        from.z + _way.z * d + _side.z * cos + _over.z * sin, big, big * (1.9 - 0.6 * u), k, level * (1 - 0.4 * u) * (lands ? 1 : 1 - u * u));
    }
    const h = this.heart, near = Math.min(reach, 1.7);
    for (let i = 0; i < h.capacity; i++) {
      const u = (age * 9 + i / h.capacity) % 1, d = u * near, big = width * (1.7 - 0.7 * u) + 0.1 * Math.sin(age * 40 + i);
      h.put(from.x + _way.x * d, from.y + _way.y * d, from.z + _way.z * d, big, big, hash(i + 40), level * (1 - 0.75 * u));
    }
    if (this.roll) {
      const gx = from.x + _way.x * reach, gy = from.y + _way.y * reach, gz = from.z + _way.z * reach, on = lands ? level : 0;
      for (let i = 0; i < this.roll.capacity; i++) {
        const at = age * 2.6 + i / this.roll.capacity, u = at % 1, k = hash(i + Math.floor(at) * 5.3), a = i * GOLDEN + k * 1.5;
        const out = splash * (0.12 + 0.88 * (1 - (1 - u) ** 1.7)) * (0.8 + 0.2 * k), big = (0.75 + 0.75 * u) * (0.8 + 0.4 * k);
        this.roll.put(gx + Math.cos(a) * out, gy + 0.2 + 0.45 * u * k, gz + Math.sin(a) * out, big, big * 0.8, k, on * (1 - u) ** 0.7);
      }
      for (let i = 0; i < this.smoke.capacity; i++) {
        const u = (age * 0.75 + i / this.smoke.capacity) % 1, k = hash(i + 61), a = i * GOLDEN + 2, out = splash * (0.75 + 0.5 * u), big = 0.9 + 1.7 * u;
        this.smoke.put(gx + Math.cos(a) * out, gy + 0.3 + 1.5 * u * (0.5 + k), gz + Math.sin(a) * out, big, big, k, 0.8 * this.look.smokiness * on * Math.min(1, u / 0.2) * (1 - u));
      }
    }
    for (const p of this.#all()) p.end();
  }
  dispose() { this.group.removeFromParent(); for (const p of this.#all()) p.dispose(); }
}

/** One blast of fire: billows thrown out and up, rolling as they cool, and the smoke they leave. Gone after `life`. */
export class FireBurst {
  constructor(look, { radius = 3, power = 1, density = 1, flat: low = false } = {}) {
    const l = this.look = FIRE_LOOKS[look]; this.radius = radius; this.low = low; this.life = 1.5 + 0.45 * power; this.age = 0; this.lag = 0.12 + 0.12 * power; // (its smoke comes after its fire, the bigger the later)
    this.group = new THREE.Group();
    this.billows = new Pieces(Math.max(5, Math.round((9 + 7 * power) * density)), l, 'billow');
    this.smoke = new Pieces(Math.max(3, Math.round((7 + 6 * power) * density)), l, 'smoke');
    this.group.add(this.billows.mesh, this.smoke.mesh);
    this.update(0);
  }
  /** Advance; false once it is over. */
  update(dt) {
    const t = this.age += dt, R = this.radius, b = this.billows, s = this.smoke;
    b.begin(t); s.begin(t);
    for (let i = 0; i < b.capacity; i++) {
      const a = i * GOLDEN, k = hash(i + 2), wait = 0.05 * (i % 3), age = t - wait; if (age < 0) continue;
      const life = 0.42 + 0.3 * k, u = age / life; if (u >= 1) continue;
      const go = 1 - (1 - u) ** 2.6, out = R * (0.16 + 0.4 * hash(i + 31)) * go, size = R * (0.3 + 0.24 * k) * (0.45 + 0.75 * go);
      b.put(Math.cos(a) * out, R * (this.low ? 0.06 : 0.1) + R * (this.low ? 0.12 : 0.42) * hash(i + 17) * go, Math.sin(a) * out, size, size, k, 1 - u * u);
    }
    for (let i = 0; i < s.capacity; i++) {
      const a = i * GOLDEN + 1, k = hash(i + 5), age = t - this.lag - 0.06 * (i % 4); if (age < 0) continue;
      const u = age / (0.8 + 0.7 * k); if (u >= 1) continue;
      const go = 1 - (1 - u) ** 2, out = R * (0.14 + 0.42 * k) * go, size = R * (0.32 + 0.5 * go);
      s.put(Math.cos(a) * out, R * 0.12 + R * (this.low ? 0.3 : 0.62) * go * (0.5 + k), Math.sin(a) * out, size, size, k, 0.75 * this.look.smokiness * Math.min(1, u / 0.15) * (1 - u) ** 1.3);
    }
    b.end(); s.end();
    return t < this.life;
  }
  dispose() { this.group.removeFromParent(); this.billows.dispose(); this.smoke.dispose(); }
}

// Fuel lying on the ground before it is lit: black, wet, creeping out to its edge, a sheen sliding over it. `lit` (0..1):
// about to catch, sparks running through it.
const FUEL_FRAGMENT = `
  varying vec2 vUv; uniform float time, fade, lit, seed;
  ${NOISE}
  void main(){ vec2 q=(vUv-.5)*2.; float r=length(q), n=fbm(q*2.6+seed*5.);
    float edge=.94+(n-.5)*.22; float a=smoothstep(edge,edge-.05,r); if(a<.01) discard;
    float sheen=smoothstep(.55,.8,fbm(q*2.2+vec2(time*.16,-time*.1)+n))*.5;
    vec3 oil=mix(vec3(.05,.042,.036),mix(vec3(.42,.3,.5),vec3(.32,.46,.44),n),sheen*.55);
    float lip=smoothstep(edge-.12,edge-.03,r)*.22;
    float spit=lit*smoothstep(.8,.9,vn(q*42.+vec2(time*6.,-time*5.)))*smoothstep(.4,.6,vn(q*4.+time*5.));
    gl_FragColor=vec4((oil+lip*vec3(.5,.42,.34))*a*.9*fade+vec3(1.,.8,.35)*spit*fade,a*.86*fade);
  }`;
export function fuelMesh(seed = 0) {
  const mesh = new THREE.Mesh(lying(), new THREE.ShaderMaterial({ ...LAID_OVER, vertexShader: FLAT_VERTEX, fragmentShader: FUEL_FRAGMENT,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { time: { value: 0 }, fade: { value: 1 }, lit: { value: 0 }, seed: { value: seed } } }));
  mesh.renderOrder = 1; mesh.position.y = 0.03; return mesh;
}

// A soft ring of pressure running out along the ground, broken like dust, thin and quick.
const SHOCK_FRAGMENT = `
  varying vec2 vUv; uniform float at, fade, seed; uniform vec3 cMid;
  ${NOISE}
  void main(){ vec2 q=(vUv-.5)*2.; float r=length(q), n=fbm(q*5.+seed*7.);
    float a=smoothstep(.16,.0,at-r)*smoothstep(.0,.035,at-r+.02)*(.4+.9*n)*fade; if(a<.004) discard;
    gl_FragColor=vec4(cMid*a,a*.35);
  }`;
export function shockMesh(color = 0xffd9a0) {
  const mesh = new THREE.Mesh(lying(), new THREE.ShaderMaterial({ ...LAID_OVER, vertexShader: FLAT_VERTEX, fragmentShader: SHOCK_FRAGMENT,
    uniforms: { at: { value: 0 }, fade: { value: 0 }, seed: { value: 0 }, cMid: { value: raw(color) } } }));
  mesh.renderOrder = 4; mesh.position.y = 0.04; return mesh;
}

// A pair of wings of light, unfurling from the point of a Valkyrie Dive and breaking up into feathers. One mesh turned
// to the eye in the shader; aFeather: side, place (0 the outermost primary, 1 the innermost), row, a number of its own.
let wingGeometry = null;
function wings() {
  if (wingGeometry) return wingGeometry;
  const at = [], own = [], uv = [], index = [], cuts = 7;
  for (const side of [-1, 1]) for (const [row, count] of [[0, 11], [1, 10], [2, 8]]) for (let i = 0; i < count; i++) {
    const from = at.length / 3, k = i / (count - 1);
    for (let c = 0; c <= cuts; c++) for (const e of [-1, 1]) { at.push(e, c / cuts, 0); own.push(side, k, row, hash(i * 7.7 + row * 3 + side)); uv.push(e * 0.5 + 0.5, c / cuts); }
    for (let c = 0; c < cuts; c++) { const a = from + c * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = wingGeometry = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aFeather', new THREE.Float32BufferAttribute(own, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  return g;
}
export function wingsMesh() {
  const mesh = new THREE.Mesh(wings(), new THREE.ShaderMaterial({ ...LAID_OVER,
    uniforms: { open: { value: 0 }, shed: { value: 0 }, fade: { value: 0 }, size: { value: 1 }, cCore: { value: raw(0xfff4d2) }, cMid: { value: raw(0xffbe55) }, cEdge: { value: raw(0xd2505a) } },
    vertexShader: `
      attribute vec4 aFeather; uniform float open, shed, size; varying vec2 vUv; varying float vGone;
      void main(){
        vUv=uv; float side=aFeather.x,k=aFeather.y,row=aFeather.z,own=aFeather.w;
        vec2 shoulder=vec2(.05,.0), wrist=vec2(.42,.42)*mix(.45,1.,open);
        vec2 root=mix(wrist,shoulder,smoothstep(.3,1.,k));
        float angle=mix(1.35,mix(.62,-1.15,pow(k,.85)),open);
        float len=mix(1.02,.5,smoothstep(.1,1.,k))*(row<.5?1.:row<1.5?.6:.34)*mix(.55,1.,open);
        float leave=clamp(shed*1.8-own*.8,0.,1.); vGone=leave;
        float wide=(.052+.02*row)*sin(3.1416*pow(uv.y,.62))*mix(1.,.6,uv.y);
        vec2 along=vec2(cos(angle),sin(angle)), across=vec2(-along.y,along.x);
        vec2 p=root+along*uv.y*len+across*(position.x*wide+.07*uv.y*uv.y);
        p+=vec2(.35*leave*(own-.2),leave*(.5+.6*own));
        vec3 right=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])+vec3(1e-5,0.,0.));
        vec3 at=modelMatrix[3].xyz+(right*p.x*side+vec3(0.,1.,0.)*p.y)*size;
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader: `
      uniform float fade; uniform vec3 cCore,cMid,cEdge; varying vec2 vUv; varying float vGone;
      void main(){ float mid=1.-abs(vUv.x-.5)*2.; float a=smoothstep(0.,.3,mid)*(1.-vGone)*fade*(1.-.35*vUv.y); if(a<.005) discard;
        vec3 c=mix(mix(cCore,cMid,smoothstep(.0,.35,vUv.y)),cEdge,smoothstep(.55,1.,vUv.y)); c=mix(c,cCore,smoothstep(.8,1.,mid)*.8);
        gl_FragColor=vec4(c*a*.5,a*.34);
          }` }));
  mesh.frustumCulled = false; mesh.renderOrder = 7; return mesh;
}

/** One of each, kept in a hidden corner so their shaders are built before the first fire (three.js drops a shader with
 *  the last material using it). */
export function warmFireKit() {
  const group = new THREE.Group(), fire = new GroundFire('pasture'), burst = new FireBurst('physic');
  fire.update({ radius: 0.01, age: 1 }); burst.update(0.2);
  group.add(fire.group, burst.group, shockMesh(), wingsMesh(), fuelMesh()); return group;
}
