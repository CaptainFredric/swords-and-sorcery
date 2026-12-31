// The ground a great Sunder's first slam broke (shared/src/greatSunder.mjs abyss) letting somebody through: the hole that
// opens under them, seen down into from above; and, for whoever fell, the shaft going up past them with the way they came
// in closing over it. The slabs round it are brokenGround.mjs WebbedGround's. Presentation only: who falls, and when, is
// the room's to say.
import * as THREE from 'three';
import { LAID_OVER, NOISE } from '../worlds/fireKit.mjs';

const clamp01 = (v) => Math.max(0, Math.min(1, v)), smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
/** opens, stays, closes: seconds; radius: metres; falls: how fast a body goes down it (metres a second a second), and when it is out of sight. */
export const HOLE = Object.freeze({ radius: 1.35, opens: 0.16, stays: 1.15, closes: 0.5, falls: 17, gone: 0.62 });
/** How far the ground lets a body down before that, all but spent (metres). */
export const SUNK = 0.26;
/** How far open it is (0..1) so long after it let somebody through. */
export const holeOpen = (age) => (age < 0 ? 0 : smooth(age / HOLE.opens) * (1 - smooth((age - HOLE.opens - HOLE.stays) / HOLE.closes)));
/** How far down it a body is by then (metres). */
export const swallowedDrop = (age) => 0.35 * clamp01(age / 0.05) + HOLE.falls * 0.5 * Math.max(0, age) ** 2;

// The rock down there, by how far round it (radians) and how far down (metres): in beds, darker the deeper, and hot at
// the lip where it has just been torn.
const ROCK = `uniform float uLip; vec3 rock(float round, float down){
  float bed=vn(vec2(sin(round)*1.6+down*.5,down*3.1)), grain=vn(vec2(cos(round)*7.+sin(round)*9.,down*5.+cos(round)*3.));
  vec3 c=mix(vec3(.13,.095,.075),vec3(.34,.26,.2),bed*.6+grain*.4);
  float seam=smoothstep(.62,.7,vn(vec2(cos(round)*3.+sin(round*2.)*2.,down*1.3)));
  return c*exp(-down*.95)+vec3(1.,.36,.08)*(exp(-down*5.)*.7*uLip+seam*exp(-down*.8)*.5*uLip); }`;

/** A hole in the ground at `at`, opening, open and closed again. { group, update(age) -> whether it is still there, dispose() } */
export class SwallowingHole {
  constructor(at, { radius = HOLE.radius, seed = Math.random() * 40 } = {}) {
    const R = radius * 1.25;
    this.group = new THREE.Group(); this.group.name = 'the hole that let them through'; this.group.position.set(at.x, at.y + 0.012, at.z);
    this.uniforms = { open: { value: 0 }, size: { value: radius }, uLip: { value: 1 }, seed: { value: seed }, middle: { value: this.group.position.clone() } };
    this.material = new THREE.ShaderMaterial({ ...LAID_OVER, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7, uniforms: this.uniforms,
      vertexShader: 'varying vec3 at; void main(){ vec4 w=modelMatrix*vec4(position,1.); at=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      // (nothing is dug: what is seen through the hole is worked out, along the line of sight to the shaft's wall)
      fragmentShader: `varying vec3 at; uniform float open,size,seed; uniform vec3 middle; ${NOISE} ${ROCK}
        void main(){ vec2 p=at.xz-middle.xz; float d=length(p), turn=atan(p.x,p.y);
          float lip=size*open*(.76+.34*vn(vec2(cos(turn)*2.2+seed,sin(turn)*2.2)));
          if(d>lip*1.22+.02||open<=0.) discard;
          vec3 way=normalize(at-cameraPosition); float a=dot(way.xz,way.xz), b=dot(p,way.xz), c=dot(p,p)-lip*lip;
          float far=(-b+sqrt(max(0.,b*b-a*c)))/max(a,1e-4), down=far*max(0.,-way.y); vec2 on=p+way.xz*far;
          float inside=1.-smoothstep(lip*.93,lip,d), scorched=1.-smoothstep(lip*.96,lip*1.22,d);
          vec3 c3=mix(vec3(.05,.03,.02)*scorched,rock(atan(on.x,on.y),down),inside)*smoothstep(.05,1.3,length(at-cameraPosition)); // (and nothing glares in the eyes of whoever goes through it)
          gl_FragColor=vec4(c3,max(inside,scorched*.8)); }` });
    this.mesh = new THREE.Mesh(new THREE.CircleGeometry(R, 40).rotateX(-Math.PI / 2), this.material);
    this.mesh.renderOrder = 3; this.group.add(this.mesh);
    this.life = HOLE.opens + HOLE.stays + HOLE.closes;
  }
  update(age) { this.uniforms.open.value = holeOpen(age); return age < this.life; }
  dispose() { this.group.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); }
}

const DEEP = 70, STONES = 12;
/** The shaft as whoever is going down it has it. set(feet, eyeY, age): where they fell, how high their eyes are now. */
export class FallShaft {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); this.group.name = 'the shaft'; this.group.visible = false;
    this.uniforms = { lid: { value: 1 }, uLip: { value: 0 }, sky: { value: new THREE.Color(0xdfe8f2) } };
    this.wall = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 2.1, DEEP, 40, 40, true).translate(0, -DEEP / 2 + 0.15, 0), new THREE.ShaderMaterial({ side: THREE.BackSide,
      vertexShader: `varying vec3 p; ${NOISE} void main(){ p=position; vec3 q=position; float t=atan(q.x,q.z); float bump=.72+.5*vn(vec2(sin(t)*2.+q.y*.37,cos(t)*2.-q.y*.6)); q.xz*=bump; gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.); }`,
      // (lit from the way in, less and less of it, and by what heat is left in the seams)
      fragmentShader: `varying vec3 p; uniform float lid; ${NOISE} ${ROCK} void main(){ float t=atan(p.x,p.z), d=-p.y; vec3 c=rock(t,fract(d*.08)*.3+.25);
        float bed=vn(vec2(sin(t)*2.,d*1.6)); float ran=abs(vn(vec2(cos(t)*2.6+d*.22,d*.55+sin(t)*2.6))-.5); c=c*(.35+1.1*bed)*exp(-d*.06)*(.4+.6*lid)*2.3+vec3(1.,.34,.08)*(1.-smoothstep(.0,.028,ran))*.7*exp(-d*.05); gl_FragColor=vec4(c,1.); }`, uniforms: this.uniforms }));
    this.lid = new THREE.Mesh(new THREE.CircleGeometry(2.3, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.uniforms,
      vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      // (the way in: daylight, and the slabs coming back together across it)
      fragmentShader: `varying vec2 p; uniform float lid; uniform vec3 sky; ${NOISE} void main(){ float t=atan(p.x,p.y), n=vn(vec2(floor(t*1.75)*3.7,1.)), edge=lid*(.75+.5*n)*1.5+.06*(vn(p*9.)-.5);
        float in_=1.-smoothstep(edge-.05,edge,length(p)); gl_FragColor=vec4(mix(vec3(.03,.022,.018),sky,in_*step(.001,lid)),1.); }` }));
    this.lid.position.y = -0.04;
    // (each face its own shade: nothing down here is lit)
    const piece = new THREE.DodecahedronGeometry(1, 0), n = piece.attributes.normal, shade = [];
    for (let i = 0; i < n.count; i += 1) { const k = 0.35 + 0.65 * (0.5 + 0.5 * (n.getY(i) * 0.7 + n.getX(i) * 0.5)); shade.push(k, k, k); }
    piece.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    this.stones = new THREE.InstancedMesh(piece, new THREE.MeshBasicMaterial({ color: 0x6a5542, vertexColors: true }), STONES);
    for (const mesh of [this.wall, this.lid, this.stones]) { mesh.frustumCulled = false; this.group.add(mesh); }
    this.place = new THREE.Object3D(); scene.add(this.group);
  }
  set(feet, eyeY, age) {
    const under = Boolean(feet) && eyeY < feet.y - 0.08;
    this.group.visible = under; if (!under) return;
    this.group.position.set(feet.x, feet.y, feet.z);
    this.uniforms.lid.value = 1 - smooth((age - 0.75) / 0.8);
    // (pieces of the slab he stood on, coming down with him)
    for (let i = 0; i < STONES; i += 1) {
      const a = i * 2.4, r = 0.55 + 0.4 * ((i * 0.37) % 1), size = 0.05 + 0.1 * ((i * 0.61) % 1);
      this.place.position.set(Math.cos(a) * r, eyeY - feet.y + 1.1 + 3.4 * ((i * 0.29) % 1) - age * (0.35 + 0.5 * ((i * 0.53) % 1)), Math.sin(a) * r);
      this.place.rotation.set(age * (1 + i % 3) + i, age * 1.7 + i * 2, i); this.place.scale.setScalar(size); this.place.updateMatrix(); this.stones.setMatrixAt(i, this.place.matrix);
    }
    this.stones.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.group.removeFromParent(); for (const mesh of [this.wall, this.lid, this.stones]) { mesh.geometry.dispose(); mesh.material.dispose(); } }
}
