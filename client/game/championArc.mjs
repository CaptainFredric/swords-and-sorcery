// The cut a champion of Stabborn lets go when he does the first of a thing (shared/src/champion.mjs CHAMPION_FIRSTS): it
// goes on without him, out over the ground the way it was cut, gold at its edge and violet behind, and what it has gone
// through stays lit a moment. Where its edge is drawn is where the host has it.
import * as THREE from 'three';
import { CHAMPION_LIGHT } from './chivalryBlade.mjs';
import { LAID_OVER } from '../worlds/fireKit.mjs';

export const ARC = Object.freeze({ stays: 0.5, trail: 5.5, tall: 1.35, tilt: 0.24 }); // (seconds its way stays lit; metres of it behind the edge; metres the edge stands, either way)
/** Its edge and how much of it is gone, `age` seconds after it was let go. */
export function arcAt({ reach, speed }, age) { const sec = reach / speed; return { front: Math.min(reach, Math.max(0, age) * speed), gone: Math.max(0, Math.min(1, (age - sec * 0.55) / (ARC.stays + sec * 0.45))), over: age >= sec + ARC.stays }; }

let grid = null;
function form() {
  if (grid) return grid;
  // (across it, how far behind the edge; and whether it lies along the ground or stands: the edge has a height of its own, for whoever it is coming at)
  const place = [], stand = [], index = [], n = 72, sheet = (rows, up) => {
    const first = stand.length;
    for (let j = 0; j <= rows; j += 1) for (let i = 0; i <= n; i += 1) { place.push(i / n * 2 - 1, j / rows, 0); stand.push(up); }
    for (let j = 0; j < rows; j += 1) for (let i = 0; i < n; i += 1) { const a = first + j * (n + 1) + i, b = a + n + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  sheet(10, 0); sheet(6, 1);
  grid = new THREE.BufferGeometry(); grid.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); grid.setAttribute('stands', new THREE.Float32BufferAttribute(stand, 1)); grid.setIndex(index); return grid;
}
const material = () => new THREE.ShaderMaterial({ ...LAID_OVER, side: THREE.DoubleSide,
  uniforms: { crescent: { value: 0 }, front: { value: 0 }, gone: { value: 0 }, spread: { value: 0.9 }, slope: { value: 0 }, tilt: { value: 0 }, seed: { value: 0 }, gold: { value: new THREE.Color(CHAMPION_LIGHT.tip) }, violet: { value: new THREE.Color(CHAMPION_LIGHT.base) } },
  vertexShader: `attribute float stands; uniform float front,spread,slope,tilt,crescent; varying vec2 lie; varying float vStands,far,vNear;
    void main(){ float u=position.x, a=u*spread, round=step(3.,spread), bow=1.-.22*u*u*(1.-round)*(1.-crescent), r=max(.35,front*bow-position.y*(1.-stands)*min(front,${ARC.trail.toFixed(1)}));
      float h=stands*(position.y*2.-1.)*${ARC.tall.toFixed(2)}*pow(max(0.,1.-u*u*(1.-round)),.6)*min(1.,.25+front/5.);
      vec3 p=vec3(sin(a)*r, h+slope*mix(cos(a),1.,crescent)*r*(1.-round)+tilt*sin(a)*min(r,4.)*(1.-round), -cos(a)*r);
      lie=vec2(u,position.y); vStands=stands; far=r; vec4 at=modelViewMatrix*vec4(p,1.); vNear=-at.z; gl_Position=projectionMatrix*at; }`,
  fragmentShader: `uniform float gone,spread,seed,front; uniform vec3 gold,violet; varying vec2 lie; varying float vStands,far,vNear;
    float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
    void main(){
      float round=step(3.,spread), ends=mix(1.-smoothstep(.5,1.,abs(lie.x)),1.,round), a, hot;
      if(vStands<.5){
        // (what is left of its way: streaks along the way it went, torn thinner as they burn out)
        float streak=vn(vec2(lie.x*spread*9.+seed,far*.35))*.6+vn(vec2(lie.x*spread*26.-seed,far*.8))*.4, edge=exp(-lie.y*16.);
        a=(edge*.95+(1.-lie.y)*(1.-lie.y)*.5*smoothstep(gone-.3,gone+.25,streak+.18))*ends; hot=edge+.35*streak*(1.-gone);
      } else {
        float y=abs(lie.y*2.-1.), torn=vn(vec2(lie.x*spread*7.+seed,y*3.-front*.6));
        a=(exp(-y*y*30.)+pow(1.-y,1.4)*.8*(.45+torn))*ends*(1.-smoothstep(.1,.75,gone)); hot=exp(-y*y*34.);
      }
      a=clamp(a,0.,1.)*(1.-smoothstep(.5,1.,gone))*smoothstep(.4,1.6,vNear);
      if(a<.006) discard; vec3 c=mix(violet,gold,clamp(hot,0.,1.)); gl_FragColor=vec4(c*a,a*.4);
    }` });

/** Those in the world just now. */
export class ChampionArcs {
  constructor(parent) { this.parent = parent; this.live = []; this.spare = []; }
  #one() { const kept = this.spare.pop(); if (kept) return kept; const mesh = new THREE.Mesh(form(), material()); mesh.name = 'ChampionArc'; mesh.frustumCulled = false; mesh.renderOrder = 12; return mesh; }
  /** Drawn once, unseen, so that its shader is there before the first of them. */
  warm() { const mesh = this.#one(); mesh.material.uniforms.gone.value = 1; return mesh; }
  /** event: the host's word of it (championArc); late: seconds since it was let go. */
  begin({ point, way, reach, speed, spread, playerId, at, type, element }, late = 0) {
    const mesh = this.#one(), u = mesh.material.uniforms, flat = Math.hypot(way.x, way.z) || 1;
    mesh.position.set(point.x, point.y - (type === 'championCrescent' ? 0 : 0.15), point.z); mesh.rotation.set(0, Math.atan2(-way.x, -way.z), 0);
    const infusion={fireball:0xff5520,frostfire:0x42dfff,gale:0x7fffd9,line_of_conduct:0xffed62};
    u.violet.value.set(CHAMPION_LIGHT.base);
    if(infusion[element])u.violet.value.lerp(new THREE.Color(infusion[element]),.72);
    u.crescent.value = Number(type === 'championCrescent');
    u.spread.value = spread * Math.PI / 180; u.slope.value = way.y / flat; u.tilt.value = spread > 30 && spread < 90 ? ARC.tilt : 0; u.seed.value = (point.x * 3.1 + point.z * 1.7) % 40;
    this.parent.add(mesh); this.live.push({ mesh, reach, speed, playerId, at, crescent: type === 'championCrescent', age: Math.max(0, late) });
  }
  stop({ playerId, bornAt, reach }) {
    const arc = this.live.find(one => one.crescent && one.playerId === playerId && one.at === bornAt);
    if (arc) arc.reach = reach;
  }
  update(dt) {
    if (!this.live.length) return;
    this.live = this.live.filter((one) => {
      one.age += dt; const { front, gone, over } = arcAt(one, one.age), u = one.mesh.material.uniforms;
      if (over) { one.mesh.removeFromParent(); this.spare.push(one.mesh); return false; }
      u.front.value = front; u.gone.value = gone; return true;
    });
  }
  dispose() { for (const mesh of [...this.live.map((one) => one.mesh), ...this.spare]) { mesh.removeFromParent(); mesh.material.dispose(); } this.live = []; this.spare = []; }
}
