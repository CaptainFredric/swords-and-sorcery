// Spearer of Bad News, seen: every thrust draws a lance of pale light from the launcher to where its point went, with a
// fainter one or two beside it, so a barrage reads as a hedge of spears and not one bobbing hook. Presentation only.
import * as THREE from 'three';

const CAPACITY = 18, LIFE = 0.2;
const raw = (hex) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

export class SpearLances {
  constructor(parent) {
    const plane = new THREE.PlaneGeometry(1, 1), g = this.geometry = new THREE.InstancedBufferGeometry();
    g.setIndex(plane.index); g.setAttribute('position', plane.attributes.position); g.setAttribute('uv', plane.attributes.uv);
    const attribute = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.from = attribute('iFrom', 3); this.to = attribute('iTo', 3); this.form = attribute('iForm', 3); g.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { cHeart: { value: raw(0xf7fff6) }, cEdge: { value: raw(0x86d8b4) } },
      // iForm: age (0..1), width, how bright
      vertexShader: `attribute vec3 iFrom,iTo,iForm; varying vec2 vUv; varying vec2 vForm; void main(){ vUv=uv; vForm=iForm.xz;
        vec3 axis=iTo-iFrom, at=mix(iFrom,iTo,uv.y); vec3 side=normalize(cross(axis,cameraPosition-at)+vec3(1e-5));
        gl_Position=projectionMatrix*viewMatrix*vec4(at+side*(uv.x-.5)*iForm.y,1.); }`,
      fragmentShader: `varying vec2 vUv,vForm; uniform vec3 cHeart,cEdge; void main(){ float age=vForm.x,y=vUv.y;
        // a needle: its tail lets go first, its head is the last of it to fade
        float w=smoothstep(0.,.5,y)*smoothstep(1.,.9,y); float across=1.-abs(vUv.x-.5)*2./max(w,.02);
        float tail=smoothstep(age*1.15-.25,age*1.15+.05,y); float a=smoothstep(0.,.55,across)*tail*(1.-age)*vForm.y; if(a<.01) discard;
        vec3 c=mix(cEdge,cHeart,smoothstep(.35,.9,across)); gl_FragColor=vec4(c*a,a*.55); }` });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; parent.add(this.mesh);
    this.items = []; this.n = 0;
  }
  thrust(from, to) {
    const axis = to.clone().sub(from), length = axis.length(); if (length < 0.2) return;
    const up = new THREE.Vector3(0, 1, 0), side = axis.clone().cross(up).normalize(), rise = side.clone().cross(axis).normalize();
    this.items.push({ from: from.clone(), to: to.clone(), age: 0, width: 0.17, bright: 1 });
    for (let i = 0; i < 2; i++) {
      const a = (this.n += 1) * 2.399963, off = side.clone().multiplyScalar(Math.cos(a) * 0.34).addScaledVector(rise, Math.sin(a) * 0.3);
      this.items.push({ from: from.clone().addScaledVector(off, 0.35).addScaledVector(axis, 0.12), to: to.clone().add(off).addScaledVector(axis, -0.08 - 0.12 * (i + 1)), age: -0.02 * (i + 1), width: 0.09, bright: 0.5 });
    }
    while (this.items.length > CAPACITY) this.items.shift();
  }
  update(dt) {
    this.items = this.items.filter((l) => (l.age += dt) < LIFE);
    let n = 0;
    for (const l of this.items) {
      if (l.age < 0) continue;
      this.from.setXYZ(n, l.from.x, l.from.y, l.from.z); this.to.setXYZ(n, l.to.x, l.to.y, l.to.z); this.form.setXYZ(n, l.age / LIFE, l.width, l.bright); n += 1;
    }
    this.geometry.instanceCount = n; this.mesh.visible = n > 0; this.from.needsUpdate = this.to.needsUpdate = this.form.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}

const ELEMENT = { fire: 0xb6f25a, frost: 0x9fe0ff, gale: 0xd8f6e2, steel: 0xdfe6ee, spark: 0xb9a4ff }, NONE = 0x6dffab;
const MOTES = 48;
/** What an infused harpoon leaves in the air behind it: motes of every element aboard, turning and fading. */
export class InfusedTrail {
  constructor(parent) {
    const g = this.geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['color', 3], ['weight', 1]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MOTES * size), size).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 color; attribute float weight; varying vec4 vC; void main(){ vC=vec4(color,weight); vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(190.*projectionMatrix[1][1]/max(1.,-mv.z)*(.4+.6*weight),1.5,34.); }`,
      fragmentShader: `varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=pow(max(0.,1.-d),1.8)*vC.a; if(a<.01) discard; gl_FragColor=vec4(vC.rgb,a); }` });
    this.points = new THREE.Points(g, this.material); this.points.frustumCulled = false; this.points.visible = false; this.points.renderOrder = 7; parent.add(this.points);
    this.motes = []; this.last = null; this.n = 0;
  }
  /** at: the head's place in flight; home: where a loaded head waits in the breech (it smoulders with what it carries). */
  update(dt, at, loads, home = null) {
    for (const m of this.motes) { m.age += dt; m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt; }
    this.motes = this.motes.filter((m) => m.age < m.life);
    if (at && loads?.length) {
      const from = this.last ?? at, gap = Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z), n = Math.min(8, Math.ceil(gap / 0.22));
      // (only while it is moving: a hook at rest in someone trails nothing)
      for (let i = 0; i < n; i++) {
        const k = (i + 1) / n, a = (this.n += 1) * 2.399963, c = raw(ELEMENT[loads[this.n % loads.length]] ?? NONE);
        if (this.motes.length >= MOTES) this.motes.shift();
        this.motes.push({ x: from.x + (at.x - from.x) * k + Math.cos(a) * 0.1, y: from.y + (at.y - from.y) * k + Math.sin(a) * 0.1, z: from.z + (at.z - from.z) * k, vx: Math.cos(a) * 0.7, vy: Math.sin(a) * 0.7 + 0.25, vz: Math.sin(a * 1.7) * 0.5, age: 0, life: 0.4 + 0.25 * ((this.n * 0.618) % 1), c });
      }
    }
    if (!at && home && loads?.length) {
      for (this.due = (this.due ?? 0) + dt * (10 + 5 * Math.min(4, loads.length)); this.due >= 1; this.due -= 1) {
        const a = (this.n += 1) * 2.399963, c = raw(ELEMENT[loads[this.n % loads.length]] ?? NONE);
        if (this.motes.length >= MOTES) this.motes.shift();
        this.motes.push({ x: home.x + Math.cos(a) * 0.1, y: home.y + Math.sin(a) * 0.1, z: home.z + Math.sin(a * 1.7) * 0.1, vx: Math.cos(a) * 0.28, vy: 0.35 + 0.2 * Math.sin(a), vz: Math.sin(a) * 0.28, age: 0, life: 0.55, c });
      }
    }
    this.last = at ? at.clone() : null;
    const { position, color, weight } = this.geometry.attributes;
    this.motes.forEach((m, i) => { position.setXYZ(i, m.x, m.y, m.z); color.setXYZ(i, m.c.r, m.c.g, m.c.b); weight.setX(i, (1 - m.age / m.life) ** 1.4); });
    position.needsUpdate = color.needsUpdate = weight.needsUpdate = true; this.geometry.setDrawRange(0, this.motes.length); this.points.visible = this.motes.length > 0;
  }
  dispose() { this.points.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}
