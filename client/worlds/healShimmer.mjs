// Healing, seen: a knight being mended stands for a moment in a shimmer of green, light climbing him from the feet in
// soft bands with small crosses rising through it. The same wherever the mending comes from (Medescision's bed, an
// Infucision harpoon). Presentation only: the host says who is being healed, and when.
import * as THREE from 'three';

const raw = (hex) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);
const LAID = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide };
const MOTES = 26, FADE = 0.7;
const fract = (x) => x - Math.floor(x);
const hash = (n) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);

let veil = null;
function veilGeometry() {
  if (veil) return veil;
  // a little wider at the shoulders than the feet, open at both ends
  const points = []; for (let i = 0; i <= 10; i++) { const y = i / 10; points.push(new THREE.Vector2(0.4 + 0.16 * Math.sin(y * Math.PI * 0.8), y)); }
  return (veil = new THREE.LatheGeometry(points, 28));
}
const veilMaterial = () => new THREE.ShaderMaterial({ ...LAID, uniforms: { time: { value: 0 }, level: { value: 0 }, burst: { value: 0 }, c1: { value: raw(0x3fe08a) }, c2: { value: raw(0xd9ffdc) } },
  vertexShader: `varying vec2 vUv; varying float vRim; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.);
    vRim=1.-abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying vec2 vUv; varying float vRim; uniform float time,level,burst; uniform vec3 c1,c2;
    void main(){ float a=vUv.x*6.2831853, y=vUv.y;
      float curl=y*7.-time*3.2+sin(a*2.+time)*.55+sin(a*3.-time*1.4)*.3;
      float band=pow(.5+.5*sin(curl),3.);
      float sweep=exp(-pow((y-burst*1.25)*5.,2.))*step(burst,.999);
      float ends=smoothstep(0.,.12,y)*smoothstep(1.,.55,y);
      float v=(band*(.18+.5*pow(vRim,1.6))+sweep*.55+.07)*ends*level;
      if(v<.004) discard; vec3 c=mix(c1,c2,clamp(band*.35+sweep*.3,0.,1.)); gl_FragColor=vec4(c*v,v*.35); }` });
const moteMaterial = () => new THREE.ShaderMaterial({ ...LAID, uniforms: { level: { value: 0 }, c1: { value: raw(0x54f09a) }, c2: { value: raw(0xf2fff0) } },
  vertexShader: `attribute float weight; varying float vW; void main(){ vW=weight; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(150.*projectionMatrix[1][1]/max(1.,-mv.z)*(.55+.45*weight),2.,40.); }`,
  // (a small cross, soft at its edges, in its own faint glow)
  fragmentShader: `varying float vW; uniform float level; uniform vec3 c1,c2; void main(){ vec2 q=abs(gl_PointCoord-.5)*2.;
    float cross_=max(smoothstep(.2,.1,q.x)*smoothstep(.72,.5,q.y),smoothstep(.2,.1,q.y)*smoothstep(.72,.5,q.x));
    float glow=pow(max(0.,1.-length(q)),2.)*.45; float a=(cross_+glow)*vW*level; if(a<.01) discard;
    gl_FragColor=vec4(mix(c1,c2,cross_*.75)*a,a*.4); }` });

export class HealShimmers {
  constructor(parent) { this.root = new THREE.Group(); this.root.name = 'HealShimmers'; parent.add(this.root); this.bodies = new Map(); }

  #make() {
    const group = new THREE.Group(), shell = new THREE.Mesh(veilGeometry(), veilMaterial());
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('weight', new THREE.BufferAttribute(new Float32Array(MOTES), 1).setUsage(THREE.DynamicDrawUsage));
    const motes = new THREE.Points(geometry, moteMaterial());
    shell.renderOrder = 6; motes.renderOrder = 7; motes.frustumCulled = false;
    group.add(shell, motes); return { group, shell, motes, age: 0, level: 0, lying: 0 };
  }

  /** Each frame for each knight. position: where he is drawn (null: gone); healing: whether he is being mended now;
   *  lying: his height is a bed's, not a standing man's. */
  show(id, position, healing, dt, { height = 1.95, wide = 1 } = {}) {
    let b = this.bodies.get(id);
    if (!b) { if (!healing || !position) return; b = this.#make(); this.root.add(b.group); this.bodies.set(id, b); }
    b.age += dt; b.level = healing && position ? Math.min(1, b.level + dt / 0.12) : b.level - dt / FADE;
    if (b.level <= 0 || !position) { this.#drop(id, b); return; }
    b.group.position.set(position.x, position.y, position.z);
    b.shell.scale.set(wide, height, wide);
    // (strongest as it takes hold, then a gentle shimmer for as long as the mending goes on)
    const u = b.shell.material.uniforms, first = Math.max(0, 1 - b.age / 0.9);
    u.time.value = b.age; u.level.value = b.level * (0.75 + 0.7 * first); u.burst.value = Math.min(1, b.age / 0.6);
    b.motes.material.uniforms.level.value = b.level * (0.85 + 0.5 * first);
    const at = b.motes.geometry.attributes.position, weight = b.motes.geometry.attributes.weight;
    for (let i = 0; i < MOTES; i++) {
      const own = hash(i + 3), rise = fract(b.age * (0.42 + 0.3 * own) + hash(i * 5 + 1)), a = i * 2.399963 + b.age * 0.7, r = (0.36 + 0.22 * hash(i + 40)) * wide;
      at.setXYZ(i, Math.cos(a) * r, 0.05 + rise * height * 1.12, Math.sin(a) * r); weight.setX(i, Math.sin(rise * Math.PI) * (0.4 + 0.6 * own));
    }
    at.needsUpdate = weight.needsUpdate = true;
  }

  #drop(id, b) { b.group.removeFromParent(); b.shell.material.dispose(); b.motes.geometry.dispose(); b.motes.material.dispose(); this.bodies.delete(id); }
  /** Those no longer in the match. */
  keepOnly(present) { for (const [id, b] of this.bodies) if (!present.has(id)) this.#drop(id, b); }
  dispose() { for (const [id, b] of this.bodies) this.#drop(id, b); this.root.removeFromParent(); }
}
