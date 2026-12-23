// The ground Flight Like Hell has flown over: baked to a black crust, cracked, molten in the cracks. It is one skin over
// everywhere burnt, not a patch per pass, so passes run together and what is burnt most stays burnt longest. The cracks
// dim as its time runs out. Nothing else's fire takes on it (the host's rule, and barren() for what is drawn).
// Where, how wide and for how long are the host's (snapshot.dragOonSuppressionZones).
import * as THREE from 'three';
import { surfaceHeightAt } from '../../shared/src/collision.mjs';

const CELL = 0.55, MAX_POINTS = 9000, REBUILD_SEC = 0.1;
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const VERTEX = `
  attribute vec4 aScorch; varying vec4 vScorch; varying vec2 vAt; varying float vFar;
  void main(){ vScorch=aScorch; vAt=position.xz; vec4 eye=modelViewMatrix*vec4(position,1.); vFar=-eye.z; gl_Position=projectionMatrix*eye; }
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
    // vScorch: how burnt, when it goes cold, how deep it was burnt, when it was last under the fire
    float rough=vn(vAt*1.7)*.6+vn(vAt*4.9)*.4;
    float burnt=smoothstep(.2,.5,vScorch.x+(rough-.5)*.5);
    float left=vScorch.y-time, there=burnt*smoothstep(0.,1.6,left);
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
    float melt=clamp(crack,0.,1.2)*heat*creep*smoothstep(.1,.7,there);
    vec3 crust=mix(vec3(.026,.022,.024),vec3(.105,.092,.09),big.y*.6+small.y*.4)*(.7+.5*rough);
    crust=mix(crust,vec3(.2,.185,.175),(1.-burnt)*.7); // ash, along its edge
    crust*=.55+.45*smoothstep(.0,.2,big.x);
    vec3 c=crust+vec3(.62,.085,.012)*halo*heat*.36*creep;
    c+=mix(vec3(.62,.05,.015),mix(vec3(1.,.36,.05),vec3(1.,.86,.5),smoothstep(.75,1.3,melt)),smoothstep(.12,.7,melt))*smoothstep(.03,.55,melt)*1.15;
    gl_FragColor=vec4(c,there*.95);
  }
`;

export class HellScorchGround {
  constructor(parent) {
    this.at = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.scorch = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.index = new THREE.BufferAttribute(new Uint16Array(MAX_POINTS * 6), 1).setUsage(THREE.DynamicDrawUsage);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', this.at); this.geometry.setAttribute('aScorch', this.scorch); this.geometry.setIndex(this.index);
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
    const told = live.reduce((s, z) => s + z.expiresAt + z.radius, live.length * 1000).toFixed(2);
    if (told !== this.told && Math.abs(now - this.builtAt) >= REBUILD_SEC) { this.#build(live, now); this.told = told; this.builtAt = now; }
    this.material.uniforms.time.value = now - this.since;
  }

  /** Whether the ground at (x, z), about `y` high, is too burnt for any other fire to show on it. */
  barren(x, y, z, now) {
    const p = this.points.get(`${Math.round(x / CELL)},${Math.round(z / CELL)}`);
    return Boolean(p && p.burnt > 0.5 && now - this.since < p.out && Math.abs(p.y - y) < 1.5);
  }

  #floor(ix, iz, y) {
    const key = `${ix},${iz},${Math.round(y)}`;
    let h = this.floors.get(key);
    if (h === undefined) { h = this.world ? surfaceHeightAt(ix * CELL, iz * CELL, y + 0.5, this.world) : y; this.floors.set(key, h); }
    return h != null && Math.abs(h - y) < 2.2 ? h : null;
  }

  #build(zones, now) {
    // (kept near zero, where a shader can still tell a tenth of a second)
    this.since = Math.min(...zones.map((z) => z.bornAt));
    const points = this.points; points.clear();
    for (const z of zones) {
      const R = z.radius + CELL * 1.5, n = Math.ceil(R / CELL), cx = Math.round(z.center.x / CELL), cz = Math.round(z.center.z / CELL);
      for (let i = cx - n; i <= cx + n; i++) for (let k = cz - n; k <= cz + n; k++) {
        const d = Math.hypot(i * CELL - z.center.x, k * CELL - z.center.z);
        if (d > R) continue;
        const key = `${i},${k}`;
        let p = points.get(key);
        if (!p) {
          const y = this.#floor(i, k, z.center.y ?? 0);
          if (y === null || points.size >= MAX_POINTS) continue;
          points.set(key, p = { i, k, y, burnt: 0, out: 0, deep: 0, lit: 0, n: 0 });
        }
        const burnt = 1 - smooth(0.68, 1.06, d / z.radius);
        p.burnt = Math.max(p.burnt, burnt);
        // (only what a pass burnt stays as long as that pass: its bare rim cools first, and lends nothing to older ground beside it)
        p.out = Math.max(p.out, (z.expiresAt - this.since) * smooth(0, 0.35, burnt));
        p.deep = Math.max(p.deep, burnt * (z.intensity ?? 1));
        p.lit = Math.max(p.lit, (z.touchedAt ?? z.bornAt) - this.since - (1 - burnt) * 2);
      }
    }
    let n = 0, m = 0;
    for (const p of points.values()) {
      p.n = n;
      this.at.setXYZ(n, p.i * CELL, p.y + 0.03, p.k * CELL); this.scorch.setXYZW(n, p.burnt, p.out, p.deep, p.lit); n++;
    }
    for (const p of points.values()) {
      const b = points.get(`${p.i + 1},${p.k}`), c = points.get(`${p.i},${p.k + 1}`), d = points.get(`${p.i + 1},${p.k + 1}`);
      if (!b || !c || !d || p.burnt + b.burnt + c.burnt + d.burnt <= 0) continue;
      if (Math.max(p.y, b.y, c.y, d.y) - Math.min(p.y, b.y, c.y, d.y) > 0.7) continue; // (never hung over an edge)
      for (const v of [p, c, b, b, c, d]) this.index.setX(m++, v.n);
    }
    this.geometry.setDrawRange(0, m);
    this.at.needsUpdate = this.scorch.needsUpdate = this.index.needsUpdate = true;
  }

  dispose() { this.mesh.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}
