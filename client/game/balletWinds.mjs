// The Gale of a Blister Ballet, seen (its rules: shared/src/ballet.mjs): the wide wind turning about the knight, which
// draws in to him on Guard, and the tornado he lets it go as. Pale air with the faintest green in it. It is thin where
// it is near the eye, so whoever is fighting in it stays plain to see.
import * as THREE from 'three';
import { LAID_OVER, raw } from '../worlds/fireKit.mjs';
import { BALLET, balletWind, tornadoPower } from '../../shared/src/ballet.mjs';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';
import { Blast, Motes } from './elementKit.mjs';


// (noise that comes round to itself across x, so a wall of it has no seam)
const AIR = `
  uniform float uTime, uFade, uNear; uniform vec3 uPale, uDeep;
  float h(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
  float vn(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=mod(i.x,per),b=mod(i.x+1.,per);
    return mix(mix(h(vec2(a,i.y)),h(vec2(b,i.y)),f.x),mix(h(vec2(a,i.y+1.)),h(vec2(b,i.y+1.)),f.x),f.y); }
  // long strands of it, wound: u once round, v along; how fast it turns, how steeply it is wound
  float strands(float u,float v,float turn,float wind,float fine){
    float broad=vn(vec2(u*4.-uTime*turn*4.+v*wind,v*3.-uTime*.5),4.);
    float thin=vn(vec2(u*7.-uTime*turn*7.*1.25+v*wind*2.,v*fine-uTime*.9),7.);
    return broad*.55+thin*.45; }`;
const air = (uniforms, vertexShader, fragment) => new THREE.ShaderMaterial({ ...LAID_OVER,
  uniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uNear: { value: 2.2 }, uPale: { value: raw(0xf3fbf1) }, uDeep: { value: raw(0x9fc9ae) }, ...uniforms },
  vertexShader, fragmentShader: `${AIR}${fragment}` });
const PUT = 'vUv=uv; vec4 mv=modelViewMatrix*vec4(p,1.); vFar=length(mv.xyz); gl_Position=projectionMatrix*mv;';

// the wind about him: a low wall of it at the rim, and what it draws along the ground
const wallMaterial = () => air({ uLevel: { value: 1 } },
  `varying vec2 vUv; varying float vFar; void main(){ vec3 p=position; p.xz*=1.+.12*uv.y; ${PUT} }`,
  `varying vec2 vUv; varying float vFar; uniform float uLevel;
   void main(){ float n=strands(vUv.x,vUv.y,.55,1.6,7.);
     float a=smoothstep(.5,.8,n)*smoothstep(0.,.12,vUv.y)*(1.-smoothstep(.3,1.,vUv.y))*smoothstep(uNear*.35,uNear,vFar)*uFade*uLevel;
     if(a<.008) discard; vec3 c=mix(uDeep,uPale,smoothstep(.55,.85,n)); gl_FragColor=vec4(c*a*.72,a*.4); }`);
const floorMaterial = () => air({},
  `varying vec2 vUv; varying float vFar; varying vec2 vP; void main(){ vec3 p=position; vP=position.xz; ${PUT} }`,
  `varying vec2 vUv; varying float vFar; varying vec2 vP;
   void main(){ float r=length(vP), u=atan(vP.x,vP.y)/6.2831853+.5; float n=strands(u,1.-r,.7,3.2,9.);
     float a=smoothstep(.52,.82,n)*smoothstep(.12,.45,r)*(1.-smoothstep(.86,1.,r))*uFade;
     a=max(a,.35*smoothstep(.9,.96,r)*(1.-smoothstep(.97,1.,r))*uFade*(.6+.8*n)); // (its edge, so that it can be seen where it ends)
     if(a<.008) discard; vec3 c=mix(uDeep,uPale,smoothstep(.5,.85,n)); gl_FragColor=vec4(c*a*.6,a*.34); }`);
// the tornado: a tall funnel that leans and wanders as it goes, a second one inside it turning faster
const funnelMaterial = (inner) => air({ uTall: { value: 1 }, uWide: { value: 1 }, uLean: { value: new THREE.Vector2() }, uIn: { value: inner }, uDirt: { value: raw(0xb08a5e) } },
  `varying vec2 vUv; varying float vFar,vRim; uniform float uTime,uTall,uWide,uIn; uniform vec2 uLean;
   void main(){ float y=uv.y, r=(.42+.2*exp(-y*14.)+.85*pow(y,1.7)+.06*sin(y*11.-uTime*6.))*uIn; vec3 p=vec3(position.x*r*uWide,y*uTall,position.z*r*uWide);
     p.xz+=uLean*y*y*uTall*.16+vec2(sin(y*4.2-uTime*2.6),cos(y*3.6-uTime*2.1))*.22*uWide*y; ${PUT}
     vRim=1.-abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); }`,
  `varying vec2 vUv; varying float vFar,vRim; uniform float uIn; uniform vec3 uDirt;
   // bands of it wound up round the funnel, broken and frayed, over a thin dark body; brown at the foot with what it lifts
   float band(float turns,float rise,float speed,float n){ return pow(.5+.5*sin(6.2831853*(vUv.x*turns-vUv.y*rise)+uTime*speed+n*5.),2.2); }
   void main(){ float n=strands(vUv.x,vUv.y,uIn<.9?1.5:1.,3.4,16.), m=vn(vec2(vUv.x*6.-uTime*7.+vUv.y*5.,vUv.y*24.),6.);
     float w=max(band(2.,4.5,9.,n),.75*band(3.,9.,14.,m))*smoothstep(.22,.62,n*.6+m*.4+.1);
     float body=.13+.2*smoothstep(.35,.95,vRim)+.75*w;
     float a=body*smoothstep(0.,.03,vUv.y)*(1.-smoothstep(.55,1.,vUv.y+.5*(n-.5)))*smoothstep(uNear*.4,uNear*1.3,vFar)*uFade;
     if(a<.008) discard; vec3 c=mix(uDeep*.62,uPale,smoothstep(.15,.75,w)); c=mix(uDirt*(.6+.7*w),c,smoothstep(.02,.34,vUv.y+.12*(m-.5)));
     gl_FragColor=vec4(c*a*.8,a*.66); }`);

let shapes = null;
const shared = () => shapes ??= { tube: new THREE.CylinderGeometry(1, 1, 1, 48, 14, true).translate(0, 0.5, 0), disc: new THREE.RingGeometry(0.05, 1, 56, 6).rotateX(-Math.PI / 2), bit: new THREE.PlaneGeometry(0.2, 0.09) };
const drawn = (geometry, material, order = 3) => { const m = new THREE.Mesh(geometry, material); m.frustumCulled = false; m.renderOrder = order; return m; };
const spinTo = (mesh, dt, fade) => { mesh.material.uniforms.uTime.value += dt; mesh.material.uniforms.uFade.value = fade; };

/** The wide wind about one knight (or the skirt of a tornado). */
function windRound(scene) {
  const { tube, disc } = shared(), wall = drawn(tube, wallMaterial()), floor = drawn(disc, floorMaterial(), 2), group = new THREE.Group();
  group.add(wall, floor); group.visible = false; scene.add(group);
  return {
    group,
    set({ x, y, z, radius, height, fade, dt, level = 1 }) {
      group.visible = fade > 0.01; if (!group.visible) return;
      group.position.set(x, y + 0.04, z); wall.scale.set(radius, height, radius); floor.scale.set(radius, 1, radius);
      wall.material.uniforms.uLevel.value = level; spinTo(wall, dt * (1 + 1.4 * (1 - Math.min(1, radius / 4.6))), fade); spinTo(floor, dt, fade);
    },
    dispose() { scene.remove(group); wall.material.dispose(); floor.material.dispose(); },
  };
}

const STREAKS = 34, _streak = new THREE.Vector3(), _run = new THREE.Vector3();
/** The air itself, in streaks: at ease they wind in toward the knight from the rim, the way it draws whoever stands
 *  there; drawn in, they whip round him, faster and brighter the longer it has been wound (0..1). */
function streaks(motes, f, time, eye) {
  const tight = f.drawnIn, wound = f.wound / BALLET.gale.spring.windSec;
  for (let i = 0; i < STREAKS; i += 1) {
    const own = (i * 0.618) % 1, pace = 0.42 + 0.3 * ((i * 0.377) % 1), turns = f.turned * pace + own, u = turns % 1, seat = i * 2.39996 + Math.floor(turns) * 1.7;
    const r = f.radius * (tight > 0.5 ? 0.55 + 0.42 * ((i * 0.27) % 1) : 1.02 - 0.8 * u), a = seat + f.turned * (tight > 0.5 ? 5 + 5 * wound : 1.1) + (1 - r / f.radius) * 2.2;
    const y = 0.15 + (0.9 + 1.3 * tight) * ((i * 0.733) % 1) + 0.25 * Math.sin(time * 2 + i);
    _streak.set(f.at.x + Math.sin(a) * r, f.at.y + y, f.at.z + Math.cos(a) * r);
    const long = (0.55 + 0.35 * tight + 0.3 * wound) * (0.7 + 0.6 * own), inward = tight > 0.5 ? 0 : 0.55;
    _run.set(Math.cos(a) - Math.sin(a) * inward, 0.06, -Math.sin(a) - Math.cos(a) * inward).normalize().multiplyScalar(long);
    const near = Math.max(0, Math.min(1, (_streak.distanceTo(eye) - 1.1) / 1.6)), glow = f.fade * near * Math.sin(Math.PI * Math.min(1, u * 1.02)) * (0.4 + 0.3 * tight + 0.35 * wound);
    if (glow > 0.01) motes.put(_streak, _run, 0.034 + 0.02 * wound, Math.min(1, glow * 1.5), 0.86, 0.97, 0.88);
  }
}

const STILL = Object.freeze({ x: 0, z: 0 });
const LEAVES = 60;
function tornado(scene) {
  const { tube, bit } = shared(), group = new THREE.Group();
  const outer = drawn(tube, funnelMaterial(1), 4), inner = drawn(tube, funnelMaterial(0.55), 3);
  // (what it has torn up on its way, going round with it)
  const torn = new THREE.InstancedMesh(bit, new THREE.MeshBasicMaterial({ color: 0x4c5638, side: THREE.DoubleSide, transparent: true }), LEAVES);
  torn.frustumCulled = false; group.add(inner, outer, torn); scene.add(group);
  const skirt = windRound(scene), at = new THREE.Object3D(); let time = 0;
  return {
    set({ x, y, z, radius, height, way, fade, dt, stood = fade }) {
      group.visible = fade > 0.01; time += dt; group.position.set(x, y, z);
      for (const m of [outer, inner]) { const u = m.material.uniforms; u.uTall.value = height * (0.35 + 0.65 * stood); u.uWide.value = radius; u.uLean.value.set(way.x, way.z).multiplyScalar(-0.6); spinTo(m, dt * 1.15, fade); }
      for (let i = 0; i < LEAVES; i += 1) {
        const k = i / LEAVES, up = (k * 7.3 + time * (0.16 + 0.12 * ((i * 5) % 7) / 7)) % 1, a = i * 2.4 + time * (6.5 - 2.6 * up), r = radius * (0.5 + 0.8 * up ** 1.5) * (0.85 + 0.3 * ((i * 3) % 5) / 5);
        at.position.set(Math.sin(a) * r, up * height * 0.85, Math.cos(a) * r); at.rotation.set(time * 5 + i, a, time * 7 + i * 2); at.scale.setScalar(fade * (0.6 + radius * 0.22) * Math.min(1, 8 * up, 5 * (1 - up)));
        at.updateMatrix(); torn.setMatrixAt(i, at.matrix);
      }
      torn.instanceMatrix.needsUpdate = true;
      skirt.set({ x, y, z, radius: radius * 1.15, height: 1.1 + radius * 0.3, fade, dt: dt * 1.8 });
    },
    dispose() { scene.remove(group); outer.material.dispose(); inner.material.dispose(); torn.material.dispose(); torn.dispose(); skirt.dispose(); },
  };
}

/** Every Ballet wind and tornado there is to be seen. */
export class BalletWinds {
  constructor(scene) { this.scene = scene; this.fields = new Map(); this.storms = new Map(); this.bursts = []; this.blasts = []; this.time = 0; this.eye = new THREE.Vector3(0, 1e4, 0); this.motes = new Motes(STREAKS * 5); this.motes.mesh.visible = false; scene.add(this.motes.mesh); }
  /** where(id): where a knight is drawn. storms: the room's, as of `at` (host seconds); now: host time. */
  update(dt, players, where, storms, { at = 0, now = 0, camera = null } = {}) {
    this.time += dt; camera?.getWorldPosition(this.eye); this.motes.begin();
    for (const f of this.fields.values()) f.want = 0;
    for (const p of players ?? []) {
      const s = p.ultimateState;
      if (!p.alive || s?.id !== 'vortex' || s.element !== 'gale' || s.phase !== 'active') continue;
      const spot = where(p.id); if (!spot) continue;
      let f = this.fields.get(p.id);
      if (!f) this.fields.set(p.id, f = { air: windRound(this.scene), fade: 0, radius: 1, turned: 0, wound: 0, at: { ...spot } });
      f.full = Number.isFinite(s.until) ? tornadoPower(ULTIMATES.vortex.activeSec - (s.until - now), ULTIMATES.vortex.activeSec) : 1; f.want = 1; f.goal = balletWind(s.emphasis).radius; f.at = { x: spot.x, y: spot.y, z: spot.z };
    }
    for (const [id, f] of this.fields) {
      f.fade += (f.want - f.fade) * (1 - Math.exp(-dt * (f.want ? 7 : 5))); f.radius += (f.goal - f.radius) * (1 - Math.exp(-dt * 9));
      if (!f.want && f.fade < 0.02) { f.air.dispose(); this.fields.delete(id); continue; }
      const drawnIn = 1 - (f.radius - BALLET.gale.tight) / (BALLET.gale.radius - BALLET.gale.tight);
      f.drawnIn = drawnIn; f.wound = drawnIn > 0.9 ? Math.min(BALLET.gale.spring.windSec, f.wound + dt) : drawnIn < 0.6 ? 0 : f.wound; f.turned += dt * (1 + drawnIn);
      const wound = f.wound / BALLET.gale.spring.windSec;
      f.air.set({ ...f.at, radius: f.radius, height: (1.5 + 1.1 * drawnIn + 0.5 * wound) * (0.4 + 0.9 * f.full), fade: f.fade, level: (0.85 + 0.45 * drawnIn + 0.5 * wound) * (0.55 + 0.6 * f.full), dt: dt * (0.6 + 0.7 * f.full) * (1 + drawnIn + 0.8 * wound) });
      streaks(this.motes, f, this.time, this.eye);
    }
    this.motes.end(); this.motes.mesh.visible = this.motes.count > 0;
    for (let i = this.blasts.length - 1; i >= 0; i -= 1) if (!this.blasts[i].update(dt)) this.blasts.splice(i, 1)[0].dispose();
    const ahead = Math.max(0, Math.min(0.25, now - at)), seen = new Set();
    for (const s of storms ?? []) {
      seen.add(s.id);
      const to = { x: s.position.x + s.direction.x * s.speed * ahead, y: s.position.y, z: s.position.z + s.direction.z * s.speed * ahead };
      let e = this.storms.get(s.id);
      if (!e) this.storms.set(s.id, e = { air: tornado(this.scene), at: to, fade: 0 });
      const k = 1 - Math.exp(-dt * 18); for (const axis of ['x', 'y', 'z']) e.at[axis] += (to[axis] - e.at[axis]) * k;
      e.fade += (1 - e.fade) * (1 - Math.exp(-dt * 6)); e.last = s;
      e.air.set({ ...e.at, radius: s.radius, height: s.height, way: s.direction, fade: e.fade, dt });
    }
    // (gone, it bursts: the whole height of it thrown open at once, thinning as it goes; or, with nothing said of a
    // burst, it opens out and thins away: never simply not there)
    for (const [id, e] of this.storms) if (!seen.has(id)) {
      e.gone = (e.gone ?? 0) + dt / 0.75; const g = Math.min(1, e.gone), s = e.last;
      if (g >= 1) { e.air.dispose(); this.storms.delete(id); continue; }
      e.air.set({ ...e.at, radius: s.radius * (1 + 1.1 * g ** 0.6), height: s.height * (e.burst ? 1 + 0.08 * g : 1 - 0.35 * g), way: s.direction, fade: e.fade * (1 - g) ** 1.4, stood: e.burst ? 1 : undefined, dt });
    }
    for (const b of [...this.bursts]) {
      b.age += dt; const t = b.age / 0.7;
      if (t >= 1) { b.air.dispose(); this.bursts.splice(this.bursts.indexOf(b), 1); continue; }
      const out = 1 - (1 - t) ** 3;
      b.air.set({ ...b.at, radius: b.core + (b.radius - b.core) * out, height: b.height * (1 + 0.1 * out), way: STILL, fade: Math.min(1, 1.5 * (1 - t)), stood: 1, dt: dt * 2.4 });
    }
  }
  /** Wound up by Guard and let go: the air about him thrown out to `reach`, over the ground and round him. */
  spring({ position, reach, power }) {
    for (const [ground, life, strength, r] of [[true, 0.42, 0.9 + 0.8 * power, reach], [false, 0.3, 0.45 + 0.4 * power, reach * 0.72]]) {
      const blast = new Blast('gale', { radius: r, ground, life, strength, height: ground ? 1.6 + power : 1.9 });
      blast.mesh.position.set(position.x, position.y + (ground ? 0.05 : 1), position.z); this.scene.add(blast.mesh); this.blasts.push(blast);
    }
  }
  /** One going out: the funnel explodes outward as a wide gusting shockwave and expanding shroud of wind. */
  burst({ id = null, point, radius, core = radius * 0.5, height }) {
    const e = id !== null ? this.storms.get(id) : null;
    if (e) {
      // Remove the live funnel immediately so the burst replaces it cleanly instead of doubling up.
      e.air.dispose();
      this.storms.delete(id);
    }
    const targetRadius = Math.max(radius, core * 1.45);
    this.bursts.push({ air: tornado(this.scene), at: { ...point }, radius: targetRadius / 0.85, core: Math.max(0.4, core * 0.8), height, age: 0 });
    for (const [ground, life, strength, r, yOff] of [[true, 0.52, 1.35, targetRadius * 1.05, 0.08], [false, 0.38, 0.85, targetRadius * 0.82, Math.min(2.2, height * 0.25)]]) {
      const blast = new Blast('gale', { radius: r, ground, life, strength, height: ground ? 2.2 : 2.4 });
      blast.mesh.position.set(point.x, point.y + yOff, point.z);
      this.scene.add(blast.mesh);
      this.blasts.push(blast);
    }
  }
  /** Where each of them is, for what is heard of it. */
  heard() { return [...this.storms.values()].filter((e) => !e.gone).map((e) => e.at); }
  dispose() { for (const e of [...this.fields.values(), ...this.storms.values(), ...this.bursts]) e.air.dispose(); for (const b of this.blasts) b.dispose(); this.blasts.length = 0; this.motes.dispose(); this.fields.clear(); this.storms.clear(); this.bursts.length = 0; }
}
