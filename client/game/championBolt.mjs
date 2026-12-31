// A champion's Dash (shared/src/champion.mjs): he goes as a bolt, and the way he went stays lit behind him, gold inside
// violet, and burns out from where he began. Of light and not of sparks: no branching, nothing out of the sky (that is
// All-Natural Disaster's).
import * as THREE from 'three';
import { CHAMPION_LIGHT } from './chivalryBlade.mjs';
import { LAID_OVER } from '../worlds/fireKit.mjs';

export const BOLT = Object.freeze({ runs: 0.4, stays: 0.6, points: 24, half: 0.62, up: 1.05 }); // (seconds he is followed for; seconds the way stays lit)
const material = () => new THREE.ShaderMaterial({ ...LAID_OVER, side: THREE.DoubleSide,
  uniforms: { gone: { value: 0 }, time: { value: 0 }, gold: { value: new THREE.Color(CHAMPION_LIGHT.tip) }, violet: { value: new THREE.Color(CHAMPION_LIGHT.base) } },
  vertexShader: `attribute vec2 lie; varying vec2 vLie; varying float vNear; void main(){ vLie=lie; vec4 at=modelViewMatrix*vec4(position,1.); vNear=-at.z; gl_Position=projectionMatrix*at; }`,
  fragmentShader: `uniform float gone, time; uniform vec3 gold, violet; varying vec2 vLie; varying float vNear;
    float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
    void main(){
      // vLie.x: metres along it from where he began; .y: -1..1 across it. It thins, and is torn into streaks, as it goes
      float along=vLie.x, torn=vn(vec2(along*.55-time*1.5,vLie.y*5.))*.6+vn(vec2(along*1.7-time*3.,vLie.y*13.))*.4, wide=1.-.55*gone, y=abs(vLie.y)/wide;
      float body=pow(max(0.,1.-y),1.4)*smoothstep(gone*.95-.25,gone*.95+.2,torn+.25), heart=exp(-y*y*26.)*(1.-smoothstep(.15,.8,gone));
      float a=clamp(body*.62+heart*.85,0.,1.)*(1.-smoothstep(.55,1.,gone))*smoothstep(0.,1.1,along)*smoothstep(1.1,3.4,vNear)*(1.-smoothstep(.6,1.,y));
      if(a<.006) discard; vec3 c=mix(violet,gold,clamp(heart*1.1+body*torn*.5,0.,1.)); gl_FragColor=vec4(c*a,a*.45);
    }` });

const _eye = new THREE.Vector3(), _way = new THREE.Vector3(), _to = new THREE.Vector3(), _side = new THREE.Vector3();
/** The ways lit in the world just now. place: () => where whoever went is, feet, in the world (or null). */
export class BoltTrails {
  constructor(parent) { this.parent = parent; this.live = []; this.spare = []; }
  #one() {
    const kept = this.spare.pop(); if (kept) return kept;
    const n = BOLT.points, geometry = new THREE.BufferGeometry(), index = [];
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage)); geometry.setAttribute('lie', new THREE.BufferAttribute(new Float32Array(n * 4), 2).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < n - 1; i += 1) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, material()); mesh.name = 'ChampionBolt'; mesh.frustumCulled = false; mesh.renderOrder = 12; return mesh;
  }
  /** Drawn once, unseen, so that its shader is there before the first of them. */
  warm() { const mesh = this.#one(); mesh.geometry.setDrawRange(0, 0); mesh.material.uniforms.gone.value = 1; return mesh; }
  begin(place) {
    const from = place?.(); if (!from) return null;
    const mesh = this.#one(), one = { mesh, place, age: 0, way: [new THREE.Vector3(from.x, from.y + BOLT.up, from.z)] }; this.parent.add(mesh); this.live.push(one); return one;
  }
  update(dt, camera) {
    if (!this.live.length) return; camera.getWorldPosition(_eye);
    this.live = this.live.filter((one) => {
      one.age += dt; const { mesh, way } = one, u = mesh.material.uniforms;
      if (one.age >= BOLT.runs + BOLT.stays) { mesh.removeFromParent(); this.spare.push(mesh); return false; }
      const at = one.age <= BOLT.runs ? one.place() : null, last = way[way.length - 1];
      if (at) { _to.set(at.x, at.y + BOLT.up, at.z); const far = _to.distanceTo(last); if (far > 6) one.age = BOLT.runs; else if (far > 0.12 && way.length < BOLT.points) way.push(_to.clone()); }
      u.gone.value = Math.max(0, one.age - BOLT.runs * 0.3) / (BOLT.stays + BOLT.runs * 0.7); u.time.value += dt;
      const { position, lie } = mesh.geometry.attributes; let far = 0;
      for (let i = 0; i < way.length; i += 1) {
        // (a band along the way he went, its face to whoever is looking)
        _way.copy(way[Math.min(way.length - 1, i + 1)]).sub(way[Math.max(0, i - 1)]).normalize(); _side.copy(_eye).sub(way[i]).cross(_way); if (_side.lengthSq() < 1e-6) _side.set(0, 1, 0); _side.normalize().multiplyScalar(BOLT.half);
        if (i) far += way[i].distanceTo(way[i - 1]);
        for (const [k, s] of [[0, -1], [1, 1]]) { position.setXYZ(i * 2 + k, way[i].x + _side.x * s, way[i].y + _side.y * s, way[i].z + _side.z * s); lie.setXY(i * 2 + k, far, s); }
      }
      position.needsUpdate = lie.needsUpdate = true; mesh.geometry.setDrawRange(0, Math.max(0, way.length - 1) * 6); return true;
    });
  }
  dispose() { for (const mesh of [...this.live.map((one) => one.mesh), ...this.spare]) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); } this.live = []; this.spare = []; }
}
