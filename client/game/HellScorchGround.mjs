// The ground Flight Like Hell has flown over. It cooks: the turf singes and browns, black crust spreads through it in
// patches, and at last the crust splits and shows the melt. The lower the blast, the quicker and the further it goes; a
// high, quick pass only singes. It is one skin over everywhere burnt, drawn along the way flown and not a patch per
// burn, so passes run together, and what is burnt most stays burnt longest. The cracks dim as its time runs out. Nothing else's fire takes on it (the host's rule, and barren() for what is drawn).
// Where, how wide and for how long are the host's (snapshot.dragOonSuppressionZones).
import * as THREE from 'three';
import { surfaceHeightAt } from '../../shared/src/collision.mjs';

const CELL = 0.55, MAX_POINTS = 9000, REBUILD_SEC = 0.1;
// how far a pass cooks the ground (of 1), and how long it takes to come most of the way there, by how low it was flown
// (intensity 0 high .. 1 low) and how often or how long
export const COOK = Object.freeze({ high: 0.5, low: 0.86, layer: 0.24, slowSec: 1.25, quickSec: 0.34, rimLag: 0.9, joinSec: 0.9, joinReach: 1.7 });
export const cookedTo = (intensity = 1, layers = 1) => Math.min(1, COOK.high + (COOK.low - COOK.high) * intensity + COOK.layer * (layers - 1));
/** How cooked a point { from, to, at, tau } is at `now`. */
export const cookAt = (p, now) => p.to + (p.from - p.to) * Math.exp(-Math.max(0, now - p.at) / p.tau);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const VERTEX = `
  attribute vec4 aScorch, aCook; uniform float time; varying vec4 vScorch; varying vec2 vAt; varying float vFar;
  void main(){ vScorch=aScorch; vScorch.x=aCook.y+(aCook.x-aCook.y)*exp(-max(0.,time-aCook.z)/max(.01,aCook.w)); vAt=position.xz; vec4 eye=modelViewMatrix*vec4(position,1.); vFar=-eye.z; gl_Position=projectionMatrix*eye; }
`;
const FRAGMENT = `
  varying vec4 vScorch; varying vec2 vAt; varying float vFar;
  uniform float time;
  float h21(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
  vec2 h22(vec2 p){ float n=h21(p); return vec2(n,h21(p+n+3.7)); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
  // plates of crust: how far in from the nearest crack, and which plate
  vec2 plates(vec2 p){
    vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 g=vec2(float(x),float(y)); float d=length(g+h22(i+g)*.86+.07-f);
      if(d<a){ b=a; a=d; id=h21(i+g+9.1); } else if(d<b) b=d;
    }
    return vec2(b-a,id);
  }
  void main(){
    // vScorch: how cooked it is by now, when it goes cold, how deep it was burnt, when it was last under the fire
    float rough=vn(vAt*1.7)*.6+vn(vAt*4.9)*.4, grain=vn(vAt*13.);
    float cook=vScorch.x+(rough-.5)*.34*smoothstep(.02,.3,vScorch.x), left=vScorch.y-time, cold=smoothstep(0.,1.6,left);
    // singed: the turf browned and thin smoke-black over it, seen through; then crust, coming in patches that join
    float singe=smoothstep(.04,.42,cook)*(.42+.3*grain);
    float crusted=smoothstep(.36,.62,cook+(grain-.5)*.16);
    float open=smoothstep(.6,.92,cook);
    float there=max(singe*(1.-crusted),crusted*.95)*cold;
    if(there<.01) discard;
    vec2 warp=vec2(vn(vAt*2.3),vn(vAt*2.3+17.))*.55;
    vec2 big=plates(vAt*.95+warp), small=plates(vAt*2.9+warp*2.);
    float width=mix(.075,.16,vScorch.z);
    float crack=smoothstep(width,.0,big.x)+.5*smoothstep(.12,.0,small.x)*smoothstep(.35,.75,rough);
    float halo=smoothstep(.42,.0,big.x);
    float fresh=exp(-max(0.,time-vScorch.w)*.9);
    float heat=clamp(smoothstep(0.,9.,left)*(.5+.5*vScorch.z)+fresh*.8,0.,1.5);
    // (the melt creeps along the cracks, so no two stretches are bright together)
    float creep=.62+.38*sin(time*1.6+vn(vAt*.8)*14.);
    float melt=clamp(crack,0.,1.2)*heat*creep*open*cold;
    vec3 crust=mix(vec3(.026,.022,.024),vec3(.105,.092,.09),big.y*.6+small.y*.4)*(.7+.5*rough);
    crust=mix(crust,vec3(.2,.185,.175),(1.-smoothstep(.5,.85,cook))*.55); // ash, where it is thin
    crust=mix(vec3(.15,.095,.04)*(.6+.7*rough),crust,crusted);
    // (the line the burning eats outward along, while the fire is on it)
    float eaten=smoothstep(.3,.42,cook)*(1.-smoothstep(.42,.6,cook))*fresh*smoothstep(.45,.75,vn(vAt*6.+time*1.3));
    crust*=.55+.45*smoothstep(.0,.2,big.x);
    vec3 c=crust+vec3(.62,.085,.012)*halo*heat*.36*creep*open+vec3(1.,.36,.06)*eaten*.9;
    c+=mix(vec3(.62,.05,.015),mix(vec3(1.,.36,.05),vec3(1.,.86,.5),smoothstep(.75,1.3,melt)),smoothstep(.12,.7,melt))*smoothstep(.03,.55,melt)*1.15;
    gl_FragColor=vec4(c,there);
  }
`;

export class HellScorchGround {
  constructor(parent) {
    this.at = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.scorch = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.cook = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.index = new THREE.BufferAttribute(new Uint16Array(MAX_POINTS * 6), 1).setUsage(THREE.DynamicDrawUsage);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', this.at); this.geometry.setAttribute('aScorch', this.scorch); this.geometry.setAttribute('aCook', this.cook); this.geometry.setIndex(this.index);
    this.material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { time: { value: 0 } }, transparent: true,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'HellScorchGround'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2;
    parent.add(this.mesh);
    this.points = new Map(); this.floors = new Map(); this.since = 0; this.told = ''; this.builtAt = -Infinity; this.world = null;
  }

  update(zones, now, world = null) {
    const live = (zones ?? []).filter((z) => z?.center && now < z.expiresAt);
    this.mesh.visible = live.length > 0;
    if (!live.length) { this.points.clear(); this.told = ''; return; }
    if (world !== this.world) { this.world = world; this.floors.clear(); this.told = ''; }
    const told = live.reduce((s, z) => s + z.expiresAt + z.radius + (z.layers ?? 1), live.length * 1000).toFixed(2);
    if (told !== this.told && Math.abs(now - this.builtAt) >= REBUILD_SEC) { this.#build(live, now); this.told = told; this.builtAt = now; }
    this.material.uniforms.time.value = now - this.since;
  }

  /** Whether the ground at (x, z), about `y` high, is too burnt for any other fire to show on it. */
  barren(x, y, z, now) {
    const p = this.points.get(`${Math.round(x / CELL)},${Math.round(z / CELL)}`);
    return Boolean(p && p.burnt > 0.5 && cookAt(p, now) > 0.4 && now - this.since < p.out && Math.abs(p.y - y) < 1.5);
  }

  #floor(ix, iz, y) {
    const key = `${ix},${iz},${Math.round(y)}`;
    let h = this.floors.get(key);
    if (h === undefined) { h = this.world ? surfaceHeightAt(ix * CELL, iz * CELL, y + 0.5, this.world) : y; this.floors.set(key, h); }
    return h != null && Math.abs(h - y) < 2.2 ? h : null;
  }

  // each burn, and the stretch flown from the one before it: a run of burns is one road, not a string of discs
  #stretches(zones) {
    const last = new Map(), out = [];
    for (const z of [...zones].sort((a, b) => a.bornAt - b.bornAt)) {
      const was = last.get(z.machineId), far = was ? Math.hypot(z.center.x - was.center.x, z.center.z - was.center.z) : 0;
      const joined = was && z.bornAt - was.touchedAt < COOK.joinSec && far < (z.radius + was.radius) * COOK.joinReach && Math.abs(z.center.y - was.center.y) < 1.8;
      out.push([joined ? was : z, z]);
      last.set(z.machineId, z);
    }
    return out;
  }

  #build(zones, now) {
    // (kept near zero, where a shader can still tell a tenth of a second)
    this.since = Math.min(...zones.map((z) => z.bornAt));
    const points = this.points, before = new Map(points); points.clear();
    for (const [w, z] of this.#stretches(zones)) {
      const reach = Math.max(w.radius, z.radius) + CELL * 1.5, dx = z.center.x - w.center.x, dz = z.center.z - w.center.z, len2 = dx * dx + dz * dz;
      const i0 = Math.floor((Math.min(w.center.x, z.center.x) - reach) / CELL), i1 = Math.ceil((Math.max(w.center.x, z.center.x) + reach) / CELL);
      const k0 = Math.floor((Math.min(w.center.z, z.center.z) - reach) / CELL), k1 = Math.ceil((Math.max(w.center.z, z.center.z) + reach) / CELL);
      for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
        const x = i * CELL, y0 = z.center.y ?? 0, q = k * CELL;
        const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((x - w.center.x) * dx + (q - w.center.z) * dz) / len2)) : 1;
        const radius = lerp(w.radius, z.radius, t), d = Math.hypot(x - w.center.x - dx * t, q - w.center.z - dz * t);
        if (d > radius + CELL * 1.5) continue;
        const key = `${i},${k}`;
        let p = points.get(key);
        if (!p) {
          const y = this.#floor(i, k, y0);
          if (y === null || points.size >= MAX_POINTS) continue;
          points.set(key, p = { i, k, y, burnt: 0, out: 0, deep: 0, lit: 0, n: 0, from: 0, to: 0, at: now, tau: Infinity, began: Infinity });
        }
        const burnt = 1 - smooth(0.3, 1.06, d / radius), strong = lerp(w.intensity ?? 1, z.intensity ?? 1, t);
        p.burnt = Math.max(p.burnt, burnt);
        // (only what a pass burnt stays as long as that pass: its bare rim cools first, and lends nothing to older ground beside it)
        p.out = Math.max(p.out, (lerp(w.expiresAt, z.expiresAt, t) - this.since) * smooth(0, 0.35, burnt));
        p.deep = Math.max(p.deep, burnt * strong);
        p.lit = Math.max(p.lit, lerp(w.touchedAt ?? w.bornAt, z.touchedAt ?? z.bornAt, t) - this.since - (1 - burnt) * 2);
        // how cooked it will come to be, and how fast: at once under a low blast, slowly under a high one or out at the rim
        const to = cookedTo(strong, lerp(w.layers ?? 1, z.layers ?? 1, t)) * smooth(0, 0.62, burnt);
        if (to > p.to) p.to = to;
        p.tau = Math.min(p.tau, lerp(COOK.slowSec, COOK.quickSec, strong) * (1 + COOK.rimLag * (1 - burnt)));
        p.began = Math.min(p.began, lerp(w.bornAt, z.bornAt, t));
      }
    }
    for (const [key, p] of points) {
      // (it goes on from however cooked it already looks; ground first seen here has been cooking since it was burnt)
      const was = before.get(key);
      if (was) { p.from = Math.min(p.to, cookAt(was, now)); p.at = now; } else p.at = p.began;
    }
    let n = 0, m = 0;
    for (const p of points.values()) {
      p.n = n;
      this.at.setXYZ(n, p.i * CELL, p.y + 0.03, p.k * CELL); this.scorch.setXYZW(n, p.burnt, p.out, p.deep, p.lit);
      this.cook.setXYZW(n, p.from, p.to, p.at - this.since, p.tau); n++;
    }
    for (const p of points.values()) {
      const b = points.get(`${p.i + 1},${p.k}`), c = points.get(`${p.i},${p.k + 1}`), d = points.get(`${p.i + 1},${p.k + 1}`);
      if (!b || !c || !d || p.burnt + b.burnt + c.burnt + d.burnt <= 0) continue;
      if (Math.max(p.y, b.y, c.y, d.y) - Math.min(p.y, b.y, c.y, d.y) > 0.7) continue; // (never hung over an edge)
      for (const v of [p, c, b, b, c, d]) this.index.setX(m++, v.n);
    }
    this.geometry.setDrawRange(0, m);
    this.at.needsUpdate = this.scorch.needsUpdate = this.cook.needsUpdate = this.index.needsUpdate = true;
  }

  dispose() { this.mesh.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}
