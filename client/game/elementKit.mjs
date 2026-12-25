// The element kit: wind, ice and lightning, drawn the way the fire kit draws fire (client/worlds/fireKit.mjs) and out of
// the same noise. Presentation only: where an element is, how wide, how strong and for how long are the host's.
//
//   Motes      soft streaks of light, each drawn along the way it goes (instanced)
//   Puffs      soft smoke, dust, fog and spray, each its own colour (instanced)
//   Whirl      air going round: a funnel, a column, or a bulge hung in the air
//   Blast      one push of air thrown out over the ground or all round, gone in half a second
//   GroundSkin what an element does to the ground it holds: rime creeping out, wind combing it, a charge crawling in it
//   IceGarden  crystals driven up out of the ground, that settle, and sink as the cold goes
//   boltStrips / boltMaterial   lightning as one glowing thread turned to the eye
import * as THREE from 'three';
import { LAID_OVER, NOISE, raw } from '../worlds/fireKit.mjs';

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export const ELEMENT_LOOKS = Object.freeze({
  gale: Object.freeze({ light: 0xf7fff0, body: 0xb9ec9a, deep: 0x5fa66a, cover: 0.3 }),
  frost: Object.freeze({ light: 0xf6feff, body: 0xa6dcf6, deep: 0x4a93cf, cover: 0.45 }),
  lightning: Object.freeze({ light: 0xfffdf0, body: 0xffdc4a, deep: 0xe08a12, cover: 0.2 }),
  fire: Object.freeze({ light: 0xffefb0, body: 0xff7a1e, deep: 0xc01f1a, cover: 0.4 }),
  steel: Object.freeze({ light: 0xffffff, body: 0xc3cbd6, deep: 0x76808f, cover: 0.4 }),
});

// --- motes and puffs ------------------------------------------------------------------------------------------------
let quad = null;
function pieces(capacity, fields) {
  quad ??= new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(quad.index); g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
  const held = {};
  for (const [name, size] of Object.entries(fields)) g.setAttribute(name, held[name] = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  return [g, held];
}

/** Streaks of light: at, half its length (a vector, the way it goes), half its width, how bright, its colour. */
export class Motes {
  constructor(capacity) {
    [this.geometry, this.held] = pieces(capacity, { iAt: 3, iAlong: 3, iForm: 2, iTint: 3 });
    this.material = new THREE.ShaderMaterial({ ...LAID_OVER, uniforms: {},
      vertexShader: `
        attribute vec3 iAt, iAlong, iTint; attribute vec2 iForm; varying vec2 vUv; varying vec3 vTint; varying float vGlow;
        void main(){
          vUv=uv*2.-1.; vTint=iTint; vGlow=iForm.y;
          vec4 at=modelViewMatrix*vec4(iAt,1.); vec3 along=mat3(modelViewMatrix)*iAlong;
          float across=length(along.xy); vec2 way=across>1e-5?along.xy/across:vec2(0.,1.); vec2 side=vec2(-way.y,way.x);
          // (one coming straight at the eye is a point, not a line; and none is thinner than can be seen)
          float half_=max(iForm.x,-at.z*.0011), long_=max(across,half_);
          at.xy+=way*vUv.y*long_+side*vUv.x*half_; at.z+=along.z*vUv.y;
          gl_Position=projectionMatrix*at;
        }`,
      fragmentShader: `
        varying vec2 vUv; varying vec3 vTint; varying float vGlow;
        void main(){
          float taper=1.-smoothstep(.1,1.,abs(vUv.y)); float across=abs(vUv.x)/max(.12,taper);
          float body=(1.-smoothstep(.15,1.,across))*taper, heart=(1.-smoothstep(0.,.45,across))*taper;
          float a=body*vGlow; if(a<.01) discard;
          gl_FragColor=vec4(mix(vTint,vec3(1.),heart*.55)*a,a*.35);
        }` });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
    this.capacity = capacity; this.count = 0;
  }
  begin() { this.count = 0; }
  put(p, along, half, glow, r, g, b) {
    if (this.count >= this.capacity) return;
    const i = this.count, h = this.held;
    h.iAt.setXYZ(i, p.x, p.y, p.z); h.iAlong.setXYZ(i, along.x, along.y, along.z); h.iForm.setXY(i, half, glow); h.iTint.setXYZ(i, r, g, b);
    this.count += 1;
  }
  end() { this.geometry.instanceCount = this.count; for (const a of Object.values(this.held)) a.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}

/** Smoke, dust, fog: at, how wide, how thick (0..1), its colour. */
export class Puffs {
  constructor(capacity) {
    [this.geometry, this.held] = pieces(capacity, { iAt: 3, iForm: 3, iTint: 3 });
    this.material = new THREE.ShaderMaterial({ ...LAID_OVER, uniforms: { time: { value: 0 } },
      vertexShader: `
        attribute vec3 iAt, iForm, iTint; varying vec2 vUv; varying vec3 vTint; varying vec2 vOwn;
        void main(){ vUv=uv*2.-1.; vTint=iTint; vOwn=iForm.yz;
          vec4 at=modelViewMatrix*vec4(iAt,1.); at.xy+=vUv*iForm.x; gl_Position=projectionMatrix*at;
          // (its lower half is counted as nearer than it is, so the ground does not cut it off in a straight line)
          vec4 near_=projectionMatrix*(at+vec4(0.,0.,min(iForm.x*2.2*max(0.,.35-vUv.y),-at.z*.5),0.)); gl_Position.z=near_.z/near_.w*gl_Position.w; }`,
      fragmentShader: `
        uniform float time; varying vec2 vUv; varying vec3 vTint; varying vec2 vOwn;
        ${NOISE}
        void main(){
          float n=fbm(vUv*1.4+vec2(vOwn.y*37.,vOwn.y*19.-time*.25));
          float a=smoothstep(0.,.7,1.-length(vUv)+(n-.5)*.85)*vOwn.x; if(a<.006) discard;
          gl_FragColor=vec4(vTint*(.78+.34*n+.1*vUv.y)*a,a);
        }` });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    this.capacity = capacity; this.count = 0;
  }
  begin(time) { this.material.uniforms.time.value = time; this.count = 0; }
  put(p, half, thick, seed, r, g, b) {
    if (this.count >= this.capacity || !(thick > 0.004)) return;
    const i = this.count, h = this.held;
    h.iAt.setXYZ(i, p.x, p.y, p.z); h.iForm.setXYZ(i, half, thick, seed); h.iTint.setXYZ(i, r, g, b);
    this.count += 1;
  }
  end() { this.geometry.instanceCount = this.count; for (const a of Object.values(this.held)) a.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}

// --- wind -----------------------------------------------------------------------------------------------------------
// (one tube for all of it, an open cylinder in turns and heights; the shader gives it its body)
let tube = null, ball = null;
const tubes = () => (tube ??= new THREE.CylinderGeometry(1, 1, 1, 40, 12, true));
const balls = () => (ball ??= new THREE.SphereGeometry(1, 40, 20));
const EYE = `float nearEye=smoothstep(.7,2.1,length(vEye));`; // nothing is drawn across the lens of whoever stands in it

/** Air going round. The group stands where its foot is. */
export class Whirl {
  constructor(look = 'gale', { shells = 3 } = {}) {
    const l = ELEMENT_LOOKS[look];
    this.group = new THREE.Group();
    this.shells = [[1, 1, 0], [0.72, 1.45, 3.7], [0.42, 1.9, 8.1]].slice(0, shells).map(([scale, pace, seed]) => {
      const mesh = new THREE.Mesh(tubes(), new THREE.ShaderMaterial({ ...LAID_OVER,
        uniforms: { time: { value: 0 }, level: { value: 0 }, form: { value: new THREE.Vector4(1, 1, 1, 0) }, lean: { value: 0 }, seed: { value: seed }, cover: { value: l.cover },
          cLight: { value: raw(l.light) }, cBody: { value: raw(l.body) }, cDeep: { value: raw(l.deep) } },
        vertexShader: `
          uniform float time, seed, lean; uniform vec4 form; varying vec2 vAt; varying vec3 vEye; varying float vRim;
          void main(){
            float h=uv.y, a=uv.x*${TAU.toFixed(6)};
            float r=mix(mix(form.x,form.y,pow(h,.75)), form.y*sqrt(max(0.,1.-pow(2.*h-1.,2.))), form.w);
            r*=1.+.07*sin(a*3.+time*5.+seed)+.05*sin(h*9.-time*6.+seed);
            // (the whole of it sways, the more the higher)
            vec3 p=vec3(cos(a)*r+sin(time*2.3+h*3.+seed)*lean*h, h*form.z, sin(a)*r+cos(time*1.9+h*2.6+seed)*lean*h);
            vAt=vec2(a,h); vec4 v=modelViewMatrix*vec4(p,1.); vEye=v.xyz;
            vec3 n=normalize(mat3(modelViewMatrix)*vec3(cos(a),.0,sin(a))); vRim=1.-abs(dot(n,normalize(v.xyz)));
            gl_Position=projectionMatrix*v;
          }`,
        fragmentShader: `
          uniform float time, level, seed, cover; uniform vec4 form; uniform vec3 cLight,cBody,cDeep;
          varying vec2 vAt; varying vec3 vEye; varying float vRim;
          ${NOISE}
          void main(){
            float a=vAt.x+time*${(6.2).toFixed(1)}+seed, h=vAt.y; vec2 round_=vec2(cos(a),sin(a));
            // long streaks climbing round it, torn along their length; nothing at its very outline, or it would be glass
            float n=fbm(round_*1.5+vec2(h*form.z*.9-time*.35,seed)), torn=vn(round_*2.3+vec2(seed,h*form.z*1.7));
            float climb=h*form.z*8.5+2.*a+seed+5.*n;
            float s=pow(.5+.5*sin(climb),4.)*smoothstep(.3,.75,torn), thin=pow(.5+.5*sin(climb*2.+a),9.)*smoothstep(.45,.8,n)*.6;
            float soft=1.-smoothstep(.62,.98,vRim), veil=n*n*.5;
            float ends=smoothstep(0.,.16,h)*(1.-smoothstep(.38+.5*torn,.62+.5*torn,h));
            ${EYE}
            float k=(s*.85+thin+veil*(.4+.8*vRim))*soft*ends*level*nearEye; if(k<.006) discard;
            vec3 c=mix(cDeep,cBody,clamp(n*1.7,0.,1.)); c=mix(c,cLight,clamp(s*.8+thin,0.,1.));
            gl_FragColor=vec4(c*k,k*mix(cover,.75,s*.5));
          }` }));
      mesh.frustumCulled = false; mesh.renderOrder = 6;
      mesh.userData = { scale, pace };
      this.group.add(mesh);
      return mesh;
    });
  }
  /** foot/top: how wide it is below and above; height; bulge: 1, a ball of air rather than a funnel; lean: how it sways. */
  update({ time, level, foot, top, height, bulge = 0, lean = 0 }) {
    this.group.visible = level > 0.004;
    for (const mesh of this.shells) {
      const u = mesh.material.uniforms, { scale, pace } = mesh.userData;
      u.time.value = time * pace; u.level.value = level; u.lean.value = lean;
      u.form.value.set(foot * scale, top * scale, height * (0.8 + 0.2 * scale), bulge);
    }
  }
  tint(look, share) {
    const l = ELEMENT_LOOKS[look];
    for (const mesh of this.shells) { const u = mesh.material.uniforms; u.cBody.value.lerp(raw(l.body), share); u.cDeep.value.lerp(raw(l.deep), share); }
  }
  dispose() { this.group.removeFromParent(); for (const mesh of this.shells) mesh.material.dispose(); }
}

/** One push of air: a shell running out to `radius` (over the ground, or all round), streaked the way it goes. */
export class Blast {
  constructor(look = 'gale', { radius = 3, ground = true, height = null, life = 0.5, strength = 1, forward = null } = {}) {
    const l = ELEMENT_LOOKS[look];
    this.age = 0; this.life = life; this.radius = radius; this.height = height ?? (ground ? radius * 0.42 : radius); this.forward = forward;
    this.mesh = new THREE.Mesh(balls(), new THREE.ShaderMaterial({ ...LAID_OVER,
      uniforms: { at: { value: 0 }, strength: { value: strength }, seed: { value: Math.random() * 9 }, low: { value: ground ? 1 : 0 }, cover: { value: l.cover },
        cLight: { value: raw(l.light) }, cBody: { value: raw(l.body) } },
      vertexShader: `
        varying vec3 vOut, vEye; varying float vRim;
        void main(){ vOut=position; vec4 v=modelViewMatrix*vec4(position,1.); vEye=v.xyz;
          vRim=1.-abs(dot(normalize(normalMatrix*normal),normalize(v.xyz))); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `
        uniform float at, strength, seed, low, cover; uniform vec3 cLight,cBody; varying vec3 vOut, vEye; varying float vRim;
        ${NOISE}
        void main(){
          if(low>.5&&vOut.y<0.) discard;
          float turn=atan(vOut.z,vOut.x); vec2 round_=vec2(cos(turn),sin(turn));
          float streak=vn(round_*9.+vec2(seed,vOut.y*2.-at*3.));
          float torn=fbm(round_*2.4+vec2(vOut.y*3.+seed,at*2.));
          float skirt=mix(1.,1.-smoothstep(.15,.95,vOut.y),low);
          float rim=smoothstep(.2,.7,vRim)*(1.-smoothstep(.72,.99,vRim));
          ${EYE}
          float k=(rim*.6+smoothstep(.55,.9,streak)*.7)*smoothstep(.25,.75,torn)*skirt*strength*pow(1.-at,1.7)*nearEye; if(k<.006) discard;
          gl_FragColor=vec4(mix(cBody,cLight,clamp(rim+streak*.4,0.,1.))*k,k*cover);
        }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
    this.update(0);
  }
  /** False once it has gone. */
  update(dt) {
    this.age += dt;
    const u = Math.min(1, this.age / this.life), out = 1 - (1 - u) ** 2.6, r = this.radius * (0.16 + 0.88 * out);
    this.mesh.scale.set(r, this.height * (0.3 + 0.75 * out), r);
    this.mesh.material.uniforms.at.value = u;
    return u < 1;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.material.dispose(); }
}

// --- the ground an element holds ------------------------------------------------------------------------------------
const SKINS = {
  // molten: what is under the plates of ground that a Full Fire has broken, seen between them; it cools as it goes
  fire: `
    float n=fbm(q*3.4+seed+vec2(time*.05,-time*.04)), vein=vn(q*10.+seed*2.+vec2(-time*.22,time*.17));
    float hot=clamp(smoothstep(.28,.72,n*.72+vein*.36)*(.12+.88*smoothstep(.32,.8,left))+running_(r),0.,1.);
    float rag=smoothstep(0.,.05,.985-.075*fbm(q*9.+seed)-r)*smoothstep(0.,.08,spread*1.12-r);
    vec3 c=mix(vec3(.07,.03,.02),cDeep,smoothstep(0.,.3,hot)); c=mix(c,cBody,smoothstep(.25,.68,hot)); c=mix(c,cLight,smoothstep(.72,1.,hot)*.85);
    float a=rag*min(1.,left*2.4); gl_FragColor=vec4(c*a,a);`,
  // scorch: what a blast leaves on the ground: black at the heart, ragged, embers going out in it
  scorch: `
    float n=fbm(q*4.+seed), fine=vn(q*17.+seed*3.); float rag=1.-smoothstep(.42,.95,r+(n-.5)*.75);
    float hot=smoothstep(.5,.85,fine*.6+n*.5)*smoothstep(.35,1.,left)*(.55+.45*sin(time*9.+n*30.))*(1.-smoothstep(.2,.8,r));
    float a=rag*(.35+.45*n)*min(1.,left*1.7); vec3 c=mix(cDeep,cLight,hot);
    gl_FragColor=vec4(vec3(.055,.04,.03)*a+c*hot*rag*.9,a);`,
  // fuse: the ground over a buried core, cracking open from the middle out as it is about to go. Its rim is where the
  // blast will reach, burning in broken lengths from the first
  fuse: `
    float n=fbm(q*5.+seed), open_=smoothstep(.0,.16,spread*1.05-r+(n-.5)*.12);
    float v1=crack(q*3.6+.45*vec2(vn(q*5.+seed),vn(q*5.+seed+9.))+seed,.075+.07*spread), v2=crack(q*8.+seed*2.,.09)*.55;
    float vein=clamp(v1+v2,0.,1.)*open_*(1.-smoothstep(.9,1.,r)), beat=.65+.35*sin(time*(9.+26.*spread)-r*7.);
    float lick=vn(vec2(atan(q.y,q.x)*7.,time*1.7+seed)), rim=smoothstep(.945,.975,r+(fbm(q*16.+seed)-.5)*.035)*(1.-smoothstep(.985,1.,r))*(.35+.65*smoothstep(.3,.7,lick));
    float hot=clamp(vein*(.45+.75*spread)*beat+rim*(.75+.25*spread),0.,1.);
    float under=(1.-r)*(1.-r)*spread*.5; vec3 c=mix(cDeep,cBody,smoothstep(.05,.5,hot)); c=mix(c,cLight,smoothstep(.62,1.,hot));
    float dark=open_*(1.-smoothstep(.86,.98,r))*.34; gl_FragColor=vec4((c*(hot+under*.6)+cBody*under*.35)*left,clamp(max(dark,hot*.7),0.,1.)*left);`,
  // cooling: where a core went off: broken black ground, its cracks white hot and going out from the edge inward
  cooling: `
    float n=fbm(q*4.6+seed), rag=1.-smoothstep(.62,.97,r+(n-.5)*.5), cool=clamp(left*1.35-r*.55+(n-.5)*.3,0.,1.);
    float v1=crack(q*3.4+.5*vec2(vn(q*5.+seed),vn(q*5.+seed+9.))+seed,.1+.16*cool), v2=crack(q*7.6+seed*2.,.1+.1*cool)*.7;
    float vein=clamp(v1+v2,0.,1.)*cool, pool=smoothstep(.45*cool+.02,.0,r)*cool*(.6+.6*n);
    float hot=clamp(vein*1.1+pool,0.,1.)*rag; vec3 c=mix(cDeep,cBody,smoothstep(.08,.5,hot)); c=mix(c,cLight,smoothstep(.6,1.,hot));
    float a=rag*(.62+.3*n)*min(1.,left*2.2); gl_FragColor=vec4(vec3(.05,.032,.024)*a+c*hot*min(1.,left*3.),a);`,
  // rime: feathers of ice running out from the blow to the edge, glinting as the eye moves over it
  frost: `
    float grow=smoothstep(0.,.12,spread*1.12-r-(fbm(q*7.+seed)-.5)*.22);
    float fern=0.; vec2 p=q*3.2; for(int i=0;i<3;i++){ float n=vn(p+seed); fern+=pow(1.-abs(2.*n-1.),7.)*(.6-.13*float(i)); p=mat2(.8,.6,-.6,.8)*p*2.05; }
    float edge=smoothstep(.72,.97,r)*(.3+.6*fbm(q*11.+seed));
    float glint=pow(vn(q*64.+seed),22.)*(.5+.5*sin(time*3.+vn(q*23.)*40.))*3.;
    float cold=.16+.2*fbm(q*4.+seed);
    float a=(cold+fern*.42+edge*.4)*grow*(1.-smoothstep(-.03,.03,r-.93-.1*(fbm(q*9.+seed)-.35)));
    float running=spread<1.?smoothstep(.1,0.,abs(r-spread))*.35:0.;
    vec3 c=mix(cDeep,cBody,clamp(.35+fern+edge,0.,1.)); c=mix(c,cLight,clamp(fern*.7+edge*.5+glint+running,0.,1.));
    a=clamp(a+running,0.,1.)*left; gl_FragColor=vec4(c*a+cLight*glint*grow*left*.5,a*.86);`,
  // wind: the ground combed round and round, in torn arcs
  gale: `
    float turn=atan(q.y,q.x), n=fbm(q*2.6+seed);
    // (three arms winding in, whole numbers of them so they meet where the circle does; torn where the wind is)
    float arm=r*11.+3.*turn+time*4.2+4.5*n; float torn=vn(vec2(cos(turn+time*1.3),sin(turn+time*1.3))*2.6+vec2(r*3.,seed));
    float s=(pow(.5+.5*sin(arm),5.)+.5*pow(.5+.5*sin(arm*2.+turn),10.))*smoothstep(.3,.8,torn)*smoothstep(.04,.24,r)*(1.-smoothstep(.8,1.,r))*smoothstep(0.,.1,spread*1.1-r);
    float a=(s*.62+.07*torn)*(1.-smoothstep(.94,1.,r))*left;
    gl_FragColor=vec4(mix(cBody,cLight,s)*a,a*.4);`,
  // a charge in the ground: branching veins, burnt in, with light still running out along them
  lightning: `
    float v1=crack(q*3.1+.5*vec2(vn(q*6.+seed),vn(q*6.+seed+9.))+seed,.085), v2=crack(q*7.4+seed*2.,.09)*.6*smoothstep(.35,.6,vn(q*3.4+seed+4.));
    float vein=clamp(v1+v2,0.,1.)*smoothstep(0.,.1,spread*1.1-r)*(1.-smoothstep(.8,1.,r));
    float beat=pow(.5+.5*sin(r*13.-time*11.+vn(q*3.+seed)*9.),3.)*(.6+.4*sin(time*37.+seed));
    float jump=step(.72,vn(vec2(floor(time*14.)*3.7,seed)));
    float light=vein*(.22+beat*1.1+jump*.45)*left, burnt=vein*.55*left;
    vec3 c=mix(cDeep,cBody,clamp(light*1.4,0.,1.)); c=mix(c,cLight,clamp(light*1.3-.45,0.,1.));
    gl_FragColor=vec4(c*light*1.25,clamp(burnt+.05*left*(1.-r),0.,1.));`,
};
const discs = new Map();
function disc(rings = 8, turns = 64) {
  const key = `${rings}:${turns}`;
  if (!discs.has(key)) {
    const at = [0, 0], index = [];
    for (let i = 1; i <= rings; i += 1) for (let j = 0; j < turns; j += 1) { const a = j / turns * TAU, r = i / rings; at.push(Math.cos(a) * r, Math.sin(a) * r); }
    for (let j = 0; j < turns; j += 1) index.push(0, 1 + (j + 1) % turns, 1 + j);
    for (let i = 1; i < rings; i += 1) for (let j = 0; j < turns; j += 1) {
      const a = 1 + (i - 1) * turns + j, b = 1 + (i - 1) * turns + (j + 1) % turns;
      index.push(a, b, a + turns, b, b + turns, a + turns);
    }
    discs.set(key, { at, index });
  }
  return discs.get(key);
}
/** warp: (x, z) of the round footprint to where it really lies, metres (the rules' own rim). */
export class GroundSkin {
  constructor(look, { radius, warp = null, lift = 0.06, seed = 0, skin = look }) {
    const l = ELEMENT_LOOKS[look], { at, index } = disc(), position = [], place = [];
    for (let i = 0; i < at.length; i += 2) {
      const x = at[i] * radius, z = at[i + 1] * radius, to = warp ? warp(x, z) : { x, z };
      position.push(to.x, lift, to.z); place.push(at[i], at[i + 1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(place, 2)); g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...LAID_OVER, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      uniforms: { time: { value: 0 }, left: { value: 1 }, spread: { value: 0 }, seed: { value: seed }, cLight: { value: raw(l.light) }, cBody: { value: raw(l.body) }, cDeep: { value: raw(l.deep) } },
      vertexShader: 'varying vec2 q; void main(){ q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 q; uniform float time,left,spread,seed; uniform vec3 cLight,cBody,cDeep; ${NOISE}
        // a crooked line where the noise crosses its middle, one width however steep the noise is there
        float crack(vec2 p,float w){ float n=vn(p), gx=vn(p+vec2(.06,0.))-n, gy=vn(p+vec2(0.,.06))-n; return 1.-smoothstep(0.,w,abs(n-.5)/max(length(vec2(gx,gy))/.06,.55)); }
        float running_(float r){ return spread<1.?smoothstep(.14,0.,abs(r-spread))*.6:0.; }
        void main(){ float r=length(q); if(r>1.) discard; ${SKINS[skin]} }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = skin === 'fire' ? -1.5 : 2; // (molten lies under the broken plates)
  }
  update({ time, left, spread }) { const u = this.mesh.material.uniforms; u.time.value = time; u.left.value = left; u.spread.value = spread; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// --- ice ------------------------------------------------------------------------------------------------------------
let crystal = null;
/** One crystal, a metre tall and about one across, its foot at the origin: six uneven sides to a slant point. */
export function crystalGeometry() {
  if (crystal) return crystal;
  const at = [], paint = [], low = new THREE.Color(0x3f8fcb), mid = new THREE.Color(0x9fdcf8), high = new THREE.Color(0xf4fdff);
  const ring = (y, r) => Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU + 0.2, k = r * (i % 2 ? 0.82 : 1); return [Math.cos(a) * k, y + (y > 0.5 ? (i % 3) * 0.05 : 0), Math.sin(a) * k]; });
  const rows = [[ring(-0.08, 0.5), low], [ring(0.32, 0.56), mid], [ring(0.7, 0.4), mid]], tip = [0.08, 1, 0.05];
  const put = (p, c) => { at.push(...p); paint.push(c.r, c.g, c.b); };
  for (let k = 1; k < rows.length; k += 1) for (let i = 0; i < 6; i += 1) {
    const j = (i + 1) % 6, [a, ca] = rows[k - 1], [b, cb] = rows[k];
    put(a[i], ca); put(b[i], cb); put(a[j], ca); put(a[j], ca); put(b[i], cb); put(b[j], cb);
  }
  for (let i = 0; i < 6; i += 1) { put(rows[2][0][i], mid); put(tip, high); put(rows[2][0][(i + 1) % 6], mid); }
  crystal = new THREE.BufferGeometry();
  crystal.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); crystal.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  crystal.computeVertexNormals();
  return crystal;
}
export const crystalMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, emissive: 0x2b79ad, emissiveIntensity: 0.42, roughness: 0.22, metalness: 0.02, transparent: true, opacity: 0.93 });

/** Instances of this material draw in as the eye comes close to them: a shard at arm's length would fill the view. */
export function shyOfEye(material, from = 1.6, to = 4.4) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        transformed*=smoothstep(${from.toFixed(2)},${to.toFixed(2)},length((modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz));
      #endif`);
  };
  material.customProgramCacheKey = () => `shy-of-eye:${from}:${to}`;
  return material;
}

const turner = new THREE.Object3D(), leaning = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** Crystals driven up round a blow, leaning out from it. They stand tall for a moment, then settle low, and last only
 *  as long as the cold does. `reach(angle)`: how far the ice goes that way. */
export class IceGarden {
  constructor({ radius, reach = () => radius, count = 26, tall = 1, hold = 0.42, low = 0.42, seed = 1, material }) {
    this.mesh = new THREE.InstancedMesh(crystalGeometry(), material, count);
    this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.renderOrder = 1;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.hold = hold; this.low = low; this.asked = -1;
    const rnd = (n) => { const s = Math.sin(n * 91.7 + seed * 47.3) * 43758.5453; return s - Math.floor(s); };
    // (in clumps, a tall one and what grew at its foot, thicker toward the middle of the ice than at its edge)
    const clumps = Math.max(3, Math.round(count / 4));
    this.own = Array.from({ length: count }, (_, i) => {
      const c = i % clumps, first = i < clumps, a = c * 2.39996 + rnd(c) * 0.5, out = 0.34 + 0.52 * Math.sqrt((c + 0.5) / clumps), r = reach(a) * out;
      const off = first ? 0 : 0.2 + 0.24 * rnd(i + 5), oa = rnd(i + 9) * TAU, h = tall * (first ? 0.62 + 0.42 * rnd(i) : 0.24 + 0.3 * rnd(i));
      const wide = h * (0.26 + 0.12 * rnd(i + 3));
      return { x: Math.cos(a) * r + Math.cos(oa) * off, z: Math.sin(a) * r + Math.sin(oa) * off, h, wide, turn: rnd(i + 2) * TAU,
        lean: [Math.cos(a) * (0.32 + 0.3 * rnd(i + 7)) + Math.cos(oa) * (first ? 0 : 0.35), Math.sin(a) * (0.32 + 0.3 * rnd(i + 7)) + Math.sin(oa) * (first ? 0 : 0.35)], wait: out * 0.13 + 0.03 * rnd(i + 4) };
    });
    this.update(0, 1);
  }
  /** age: seconds since the blow; left: how much of the cold is left (1..0). */
  update(age, left) {
    this.own.forEach((o, i) => {
      const t = clamp01((age - o.wait) / 0.13), up = t < 1 ? 1.18 * (1 - (1 - t) ** 3) : 1.18 - 0.18 * clamp01((age - o.wait - 0.13) / 0.12);
      const settled = clamp01((age - this.hold - o.wait) / 0.5), h = o.h * up * (1 - (1 - this.low) * settled * settled * (3 - 2 * settled)) * clamp01(left * 2.6);
      turner.position.set(o.x, -0.04 * (1 - left), o.z);
      turner.quaternion.setFromUnitVectors(UP, leaning.set(o.lean[0], 1, o.lean[1]).normalize());
      turner.rotateY(o.turn);
      turner.scale.set(o.wide * Math.min(1, up) * (0.6 + 0.4 * left), Math.max(0.001, h), o.wide * Math.min(1, up) * (0.6 + 0.4 * left));
      turner.updateMatrix();
      this.mesh.setMatrixAt(i, turner.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); }
}

let burstIce = null;
/** Ice breaking out of the point a cold bolt struck: spikes driven out every way at once, which then let go and scatter. */
export class IceBurst {
  constructor({ radius = 1.4, count = 14, seed = Math.random() * 90, floor = null } = {}) {
    if (!burstIce) { burstIce = shyOfEye(crystalMaterial(), 0.7, 2.1); burstIce.emissive.setHex(0x3f9fdc); burstIce.emissiveIntensity = 0.75; }
    this.mesh = new THREE.InstancedMesh(crystalGeometry(), burstIce, count);
    this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.age = 0; this.radius = radius; this.floor = floor; this.life = 0.62;
    const rnd = (n) => { const s = Math.sin(n * 91.7 + seed * 47.3) * 43758.5453; return s - Math.floor(s); };
    this.own = Array.from({ length: count }, (_, i) => {
      const y = 1 - 1.55 * (i + 0.5) / count, a = i * 2.39996 + seed, flat = Math.sqrt(Math.max(0, 1 - y * y));
      return { way: new THREE.Vector3(Math.cos(a) * flat + 0.5 * (rnd(i + 21) - 0.5), y + 0.12 + 0.5 * (rnd(i + 22) - 0.5), Math.sin(a) * flat + 0.5 * (rnd(i + 23) - 0.5)).normalize(), long: 0.34 + 1.05 * rnd(i) ** 1.6, wide: 0.13 + 0.09 * rnd(i + 3), turn: rnd(i + 7) * TAU, fling: 1.6 + 2.2 * rnd(i + 5), wait: 0.025 * rnd(i + 9) };
    });
    this.update(0);
  }
  /** False once it has gone. */
  update(dt) {
    const t = this.age += dt, R = this.radius;
    this.own.forEach((o, i) => {
      const grown = 1 - (1 - clamp01((t - o.wait) / 0.075)) ** 3, loose = Math.max(0, t - 0.17 - o.wait), left = 1 - clamp01(loose / 0.4);
      const long = R * 0.62 * o.long * grown * (0.35 + 0.65 * left) * Math.min(1, left * 3), off = R * 0.05 + loose * o.fling * R * 0.55;
      turner.position.copy(o.way).multiplyScalar(off); turner.position.y -= 3.6 * loose * loose;
      if (this.floor !== null) turner.position.y = Math.max(this.floor, turner.position.y);
      turner.quaternion.setFromUnitVectors(UP, o.way); turner.rotateY(o.turn); if (loose) turner.rotateX(loose * (4 + 5 * o.wide * 4) * (i % 2 ? 1 : -1));
      const wide = Math.max(1e-4, R * 0.62 * o.long * o.wide * grown * Math.min(1, left * 2)); turner.scale.set(wide, Math.max(1e-4, long), wide);
      turner.updateMatrix(); this.mesh.setMatrixAt(i, turner.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    return t < this.life;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); }
}

// --- lightning ------------------------------------------------------------------------------------------------------
/** Threads of lightning as one mesh, each turned to the eye in the shader. threads: [{ points, width }]. */
export function boltStrips(threads) {
  const at = [], next = [], own = [], index = [];
  for (const { points, width } of threads) {
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1], b = points[i], from = at.length / 3, taper = (k) => width * (1 - 0.7 * (k / (points.length - 1)) ** 2);
      for (const [p, q, k, end] of [[a, b, i - 1, -1], [b, a, i, 1]]) for (const side of [-1, 1]) {
        at.push(p.x, p.y, p.z); next.push(q.x, q.y, q.z); own.push(side * -end, end, taper(k));
      }
      index.push(from, from + 1, from + 2, from + 1, from + 3, from + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aNext', new THREE.Float32BufferAttribute(next, 3)); g.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 3));
  g.setIndex(index);
  return g;
}
export function boltMaterial(look = 'lightning') {
  const l = ELEMENT_LOOKS[look];
  return new THREE.ShaderMaterial({ ...LAID_OVER, uniforms: { glow: { value: 1 }, cLight: { value: raw(l.light) }, cBody: { value: raw(l.body) }, cDeep: { value: raw(l.deep) } },
    vertexShader: `
      attribute vec3 aNext, aOwn; varying vec2 vAt; varying float vLong, vNear;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.), q=modelViewMatrix*vec4(aNext,1.); vec2 way=q.xy-p.xy; float l=length(way); way=l>1e-6?way/l:vec2(0.,1.);
        // (the light round it is four times the width of the thread; each length of it runs on past its corners)
        float half_=max(aOwn.z,-p.z*.0012)*4.2; vAt=vec2(aOwn.x,aOwn.y); vLong=half_/max(1e-4,distance(p.xyz,q.xyz)*.5+half_);
        // (across the lens it would be a white wall: it thins away close to the eye)
        vNear=smoothstep(1.4,4.2,-p.z);
        p.xy+=vec2(-way.y,way.x)*aOwn.x*half_*-aOwn.y-way*half_;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform float glow; uniform vec3 cLight,cBody,cDeep; varying vec2 vAt; varying float vLong, vNear;
      void main(){
        // a capsule: the same roundness at its corners as along it, so one length runs into the next
        float past=max(0.,abs(vAt.y)-(1.-vLong))/max(vLong,1e-4), d=length(vec2(vAt.x,past));
        float core=1.-smoothstep(.14,.27,d), body=1.-smoothstep(.2,.5,d), halo=pow(max(0.,1.-d),2.6);
        float a=(core+body*.55+halo*.42)*glow*vNear; if(a<.008) discard;
        vec3 c=cDeep*halo*.55+cBody*body*.75+cLight*core;
        gl_FragColor=vec4(c*glow*vNear,clamp(core+body*.3,0.,1.)*glow*vNear*.8);
      }` });
}

/** The Windblade's sheet of air: its own colours (rgba) at each point, torn into streaks running back off its edge.
 *  uv: across it, and back from its leading edge. */
export function sheetMaterial() {
  return new THREE.ShaderMaterial({ ...LAID_OVER, uniforms: { time: { value: 0 } },
    vertexShader: 'attribute vec4 color; varying vec4 vTint; varying vec2 vAt; void main(){ vTint=color; vAt=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `
      uniform float time; varying vec4 vTint; varying vec2 vAt; ${NOISE}
      void main(){
        // (air swept back toward both tips off a bright leading lip)
        float x=vAt.x*2.-1., torn=fbm(vec2(x*2.4,vAt.y*2.6-time*5.)), streak=smoothstep(.45,.85,vn(vec2(abs(x)*5.-vAt.y*3.2+time*3.,vAt.y*7.-time*10.)));
        float lip=1.-smoothstep(0.,.22,vAt.y);
        float a=clamp(vTint.a*(.5*torn+.9*streak*torn+1.6*lip),0.,1.); if(a<.006) discard;
        gl_FragColor=vec4(mix(vTint.rgb,vec3(1.),streak*.35+lip*.35)*a,a*.6);
      }` });
}

/** One of each, unseen, so every shader is built before the first blow (three.js drops a shader with the last material
 *  using it, so these are kept). */
export function warmElementKit() {
  const group = new THREE.Group();
  group.name = 'element kit (kept warm, never seen)';
  const whirl = new Whirl(), blast = new Blast(); whirl.update({ time: 0, level: 1, foot: 1, top: 1, height: 1 });
  group.add(whirl.group, blast.mesh);
  for (const skin of Object.keys(SKINS)) group.add(new GroundSkin(ELEMENT_LOOKS[skin] ? skin : 'fire', { radius: 0.01, skin }).mesh);
  const bolt = new THREE.Mesh(boltStrips([{ points: [new THREE.Vector3(), new THREE.Vector3(0, 0.01, 0)], width: 0.001 }]), boltMaterial());
  bolt.frustumCulled = false; group.add(bolt);
  group.scale.setScalar(1e-5); group.position.y = -1e4;
  return group;
}
