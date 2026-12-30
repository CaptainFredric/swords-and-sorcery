// A slam of a great Sunder's with no ground to meet (shared/src/greatSunder.mjs wake): the air parted instead. A front of
// it goes out in a wide arc, torn to streaks and ragged at both ends, with the parting down the middle of it left dark;
// then what was emptied fills, and everything runs back in along the way it went. Presentation only.
import * as THREE from 'three';
import { NOISE } from '../worlds/fireKit.mjs';
import { GREAT_SUNDER } from '../../shared/src/greatSunder.mjs';

const clamp01 = (v) => Math.max(0, Math.min(1, v)), smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const { reach, speed, spread, high, rushSec } = GREAT_SUNDER.wake, OUT = reach / speed;
export const AIR_WAKE = Object.freeze({ from: 0.9, rush: 0.26, life: rushSec + 0.42 });
/** Where its front is (metres) and how much of it there is to see, so long after the slam; back: 0..1, the air returning. */
export function wakeAt(age) {
  const out = clamp01(age / OUT);
  return { front: AIR_WAKE.from + (reach - AIR_WAKE.from) * out, seen: smooth(age / 0.03) * (1 - smooth((age - OUT * 0.72) / (rushSec - OUT * 0.72 + 0.04))), back: clamp01((age - rushSec) / AIR_WAKE.rush) };
}

const LAGS = [0, 0.4, 0.95, 1.7, 2.7], ACROSS = 48, UP = 10, STREAKS = 44;
function geometries() {
  const at = [], lag = [], index = [];
  LAGS.forEach((_, k) => { const base = at.length / 3; for (let i = 0; i <= ACROSS; i += 1) for (let j = 0; j <= UP; j += 1) { at.push(i / ACROSS * 2 - 1, j / UP * 2 - 1, k); lag.push(LAGS[k]); }
    for (let i = 0; i < ACROSS; i += 1) for (let j = 0; j < UP; j += 1) { const a = base + i * (UP + 1) + j, b = a + UP + 1; index.push(a, b, b + 1, a, b + 1, a + 1); } });
  const front = new THREE.BufferGeometry(); front.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); front.setAttribute('aLag', new THREE.Float32BufferAttribute(lag, 1)); front.setIndex(index);
  // the air coming back: long thin streaks, each lying along the line it will run in by
  const p = [], who = [], ix = [];
  for (let i = 0; i < STREAKS; i += 1) { const r = (n) => { const s = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return s - Math.floor(s); }, b = p.length / 3;
    for (const [x, y] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { p.push(x, y, 0); who.push(r(1) * 2 - 1, r(2) * 2 - 1, 0.35 + 0.65 * r(3), r(4)); } ix.push(b, b + 2, b + 3, b, b + 3, b + 1); }
  const back = new THREE.BufferGeometry(); back.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); back.setAttribute('aWho', new THREE.Float32BufferAttribute(who, 4)); back.setIndex(ix);
  return { front, back };
}

const SOFT = { transparent: true, depthWrite: false, side: THREE.DoubleSide };
export class AirWake {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); this.group.name = 'the air parted'; this.group.visible = false;
    const g = geometries(), spreads = (spread * Math.PI / 180).toFixed(4), tall = (high * 0.8).toFixed(3);
    this.uniforms = { uFront: { value: 0 }, uSeen: { value: 0 }, uBack: { value: 0 }, uAge: { value: 0 }, uSeed: { value: 0 } };
    this.front = new THREE.Mesh(g.front, new THREE.ShaderMaterial({ ...SOFT, uniforms: this.uniforms,
      vertexShader: `attribute float aLag; uniform float uFront; varying vec3 q; varying float lag; void main(){ q=position; lag=aLag; float r=max(.25,uFront-aLag*(.5+.5*uFront/8.)), a=position.x*${spreads};
        r-=.9*position.x*position.x*(r/8.); float h=${tall}*pow(max(0.,1.-position.x*position.x),.55)*min(1.,.3+r/5.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(sin(a)*r,position.y*h,-cos(a)*r,1.); }`,
      fragmentShader: `varying vec3 q; varying float lag; uniform float uSeen,uAge,uSeed,uFront; ${NOISE} void main(){ if(uSeen<=0.) discard;
        float up=1.-q.y*q.y, ends=1.-smoothstep(.55,1.,abs(q.x)+.22*(vn(vec2(q.y*5.,uSeed))-.5));
        // (drawn out along the way it bows, thickest at the height the edge crossed, and ragged behind)
        float sag=q.y+.18*q.x*q.x, torn=vn(vec2(q.x*2.6+uSeed-uAge*5.,sag*8.+lag*4.)), fine=vn(vec2(q.x*7.-uSeed+uAge*9.,sag*22.+lag*9.));
        float body=smoothstep(.3+.09*lag,.85,torn*.62+fine*.42)*exp(-sag*sag*(4.2+lag*1.2))*ends, slit=exp(-pow(q.x*(11.+6.*abs(q.y)),2.))*up;
        vec3 c=mix(vec3(.80,.83,.88),vec3(1.,.98,.94),fine); float a=body*(.95-.2*lag)*uSeen;
        c=mix(c,vec3(.05,.03,.09),clamp(slit*1.4,0.,1.)); a=max(a,slit*.75*uSeen*(1.-lag*.22));
        gl_FragColor=vec4(c,clamp(a,0.,1.)); }` }));
    this.back = new THREE.Mesh(g.back, new THREE.ShaderMaterial({ ...SOFT, uniforms: this.uniforms,
      vertexShader: `attribute vec4 aWho; uniform float uBack; varying float along,across,k; void main(){ along=position.x; across=position.y;
        float t=clamp(uBack*1.35-aWho.w*.35,0.,1.), go=t*t; k=smoothstep(0.,.12,t)*(1.-smoothstep(.72,1.,t));
        float far=${reach.toFixed(2)}*aWho.z, r=mix(far,.5,go)+along*mix(.5,2.6,t)*aWho.z, a=aWho.x*${spreads}*mix(1.,.55,go), y=aWho.y*${tall}*mix(1.,.25,go)*(1.-.4*aWho.x*aWho.x);
        vec4 m=modelViewMatrix*vec4(sin(a)*r,y,-cos(a)*r,1.), n=modelViewMatrix*vec4(sin(a)*(r+.2),y,-cos(a)*(r+.2),1.); vec2 w=normalize((n.xy/-n.z-m.xy/-m.z)+vec2(1e-5));
        m.xy+=vec2(-w.y,w.x)*position.y*.017*(1.+aWho.w); gl_Position=projectionMatrix*m; }`,
      fragmentShader: 'varying float along,across,k; void main(){ float a=k*(1.-across*across)*sin(along*3.1416)*.6; if(a<=.003) discard; gl_FragColor=vec4(.93,.94,.97,a); }' }));
    for (const mesh of [this.front, this.back]) { mesh.frustumCulled = false; mesh.renderOrder = 6; this.group.add(mesh); }
    scene.add(this.group);
  }
  begin(point, way, now) {
    this.at = now; this.uniforms.uSeed.value = (now * 7.3) % 50; this.group.position.set(point.x, point.y, point.z);
    this.group.lookAt(point.x - way.x, point.y - way.y, point.z - way.z); this.group.visible = true; this.update(now);
  }
  update(now) {
    if (this.at === undefined) return false;
    const age = now - this.at; if (!(age >= -0.2 && age < AIR_WAKE.life)) { this.at = undefined; this.group.visible = false; return false; }
    const { front, seen, back } = wakeAt(Math.max(0, age)); Object.assign(this.uniforms.uFront, { value: front }); this.uniforms.uSeen.value = seen; this.uniforms.uBack.value = back; this.uniforms.uAge.value = Math.max(0, age);
    this.front.visible = seen > 0; this.back.visible = back > 0; return true;
  }
  dispose() { this.group.removeFromParent(); for (const mesh of [this.front, this.back]) { mesh.geometry.dispose(); mesh.material.dispose(); } }
}
