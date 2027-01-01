// The champion (shared/src/champion.mjs) as he is seen: cloth and visor purple, and the gold he is lit with, in the world
// and on the arms in view. How he comes to be him is championFilm.mjs.
import * as THREE from 'three';
import { bladeLength, techniqueScale } from '../../shared/src/championTechnique.mjs';
import { starTexture } from './softTextures.mjs';
import { CHAMPION, CHAMPION_FIRSTS, championOf, championScene, championAct } from '../../shared/src/champion.mjs';
import { PASS, FLIP, crossing, passRoll } from './championFilm.mjs';
import { Motes } from './elementKit.mjs';
import { LAID_OVER } from '../worlds/fireKit.mjs';
import { CHAMPION_LIGHT, drawnBlade } from './chivalryBlade.mjs';
import { VORTEX_BLADES } from './vortexBlade.mjs';
import { createWhirlBlade } from './whirlBlade.mjs';
import { CHAMPION_SWORD, hangChampionSword } from './championBlade.mjs';

const clamp01 = (v) => Math.max(0, Math.min(1, v)), smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
export const CHAMPION_GOLD = 0xffbe3c;
const GOLD = new THREE.Color(CHAMPION_GOLD), VIOLET = new THREE.Color(CHAMPION_LIGHT.base), PALE = new THREE.Color(0xfff0be), PORCELAIN = new THREE.Color(0xf2ede4), VISOR = { color: new THREE.Color(0.1, 0.02, 0.2), emissive: new THREE.Color(0.34, 0.05, 0.62) };
// (what hangs in the air behind the blade as it is lifted: gold off the steel, and violet as it cools)
export const PASS_LIGHT = Object.freeze({ tip: 0xffd873, base: 0xffa81e, wake: 0x7a22ee });
const WAKE = Object.freeze({ points: 26, staySec: 0.44, minStep: 0.14, half: 0.46, sprintHalf: 0.68 });

/** How much the champion a knight is (0..1): all of him from the blade's passing, and out of him slowly as it ends. */
export function championShare(player, nowSec) {
  const champion = championOf(player), state = player?.ultimateState; if (!champion || state.phase !== 'active') return 0;
  return smooth((state.until - nowSec) / 0.5);
}

const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}`;
// Two of them over him, as smooth as he is not (his plates are flat: lit each by itself they are a drawing of him, not a
// light round him): one on him, gold along whatever is turned away from the eye; and one standing out from him all
// round, rising like heat, which is the aura. Only where the blade has passed
const gildMaterial = (thick, aura = false) => new THREE.ShaderMaterial({ ...LAID_OVER, side: aura ? THREE.BackSide : THREE.FrontSide, defines: aura ? { AURA: 1 } : {},
  uniforms: { level: { value: 0 }, flare: { value: 0 }, time: { value: 0 }, wipe: { value: new THREE.Vector4(0, 0, 0, 1) }, thick: { value: thick }, gold: { value: GOLD }, pale: { value: PALE } },
  vertexShader: `#include <common>
    #include <skinning_pars_vertex>
    uniform float thick, time, flare; attribute vec3 round; varying vec3 vN, vE, vW; ${NOISE}
    void main(){
      vec3 objectNormal=round;
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec3 out_=normalize(objectNormal); vN=normalize(normalMatrix*out_); vec3 stood=(modelMatrix*vec4(transformed,1.)).xyz; float stands=thick*(1.+.8*flare);
      #ifdef AURA
        stands*=.55+1.1*vn(vec2(stood.x*6.+stood.z*6.,stood.y*4.-time*2.6)); 
      #endif
      vec4 w=modelMatrix*vec4(transformed+out_*stands,1.);
      #ifdef AURA
        w.y+=stands*.5;
      #endif
      vW=w.xyz; vec4 at=viewMatrix*w; vE=-at.xyz; gl_Position=projectionMatrix*at;
      #ifdef AURA
        // (behind him wherever it is: round him, never over his face)
        vec4 back=projectionMatrix*vec4(at.xy,at.z-.45,1.); gl_Position.z=back.z/back.w*gl_Position.w;
      #endif
    }`,
  fragmentShader: `uniform float level, flare, time; uniform vec4 wipe; uniform vec3 gold, pale; varying vec3 vN, vE, vW; ${NOISE}
    void main(){
      float side=dot(wipe.xyz,vW)+wipe.w; if(side<0.) discard;
      float to=abs(dot(normalize(vN),normalize(vE))), up=vn(vec2(vW.x*9.+vW.z*9.,vW.y*5.-time*2.4))*.6+vn(vec2(vW.x*21.-vW.z*17.,vW.y*11.-time*4.6))*.4, edge=dot(wipe.xyz,wipe.xyz)>.5?exp(-side*20.):0.;
      #ifdef AURA
        float a=pow(to,1.5)*(.16+.5*up*up)*(1.+.7*flare)*level, light=.2*up+.35*flare;
      #else
        float rim=pow(1.-to,3.), a=(rim*(.3+.4*up)+flare*(.06+.45*rim)+edge*.7)*level, light=rim*up+flare*.5+edge*.6;
      #endif
      a=clamp(a,0.,1.); if(a<.008) discard;
      gl_FragColor=vec4(mix(gold,pale,clamp(light,0.,1.))*a,a*.3);
    }` });
/** The way out from each corner of a flat-sided thing, as though it were round: the mean of every face that meets there. */
export function roundOut(geometry) {
  if (geometry.getAttribute('round')) return geometry;
  const at = geometry.getAttribute('position'), n = geometry.getAttribute('normal'), sums = new Map(), keys = new Array(at.count), out = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i += 1) {
    const key = keys[i] = `${Math.round(at.getX(i) * 2000)},${Math.round(at.getY(i) * 2000)},${Math.round(at.getZ(i) * 2000)}`; let sum = sums.get(key); if (!sum) sums.set(key, sum = [0, 0, 0]);
    sum[0] += n.getX(i); sum[1] += n.getY(i); sum[2] += n.getZ(i);
  }
  for (let i = 0; i < at.count; i += 1) { const s = sums.get(keys[i]), l = Math.hypot(...s); if (l > 1e-4) out.set([s[0] / l, s[1] / l, s[2] / l], i * 3); else out.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3); }
  geometry.setAttribute('round', new THREE.BufferAttribute(out, 3)); return geometry;
}
const haloMaterial = () => new THREE.ShaderMaterial({ ...LAID_OVER, uniforms: { level: { value: 0 }, time: { value: 0 }, gold: { value: GOLD } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv*2.-1.; vec4 at=modelViewMatrix*vec4(0.,0.,0.,1.); vec2 s=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz)); at.xy+=position.xy*s; at.z-=.35; gl_Position=projectionMatrix*at; }`,
  fragmentShader: `uniform float level, time; uniform vec3 gold; varying vec2 vUv; ${NOISE}
    void main(){ float r=length(vUv), a=atan(vUv.y,vUv.x), ray=.72+.28*vn(vec2(a*3.2+7.,time*.35))+.16*vn(vec2(a*9.,time*.6-r*2.)); float glow=pow(max(0.,1.-r),1.7)*ray*level; if(glow<.004) discard; gl_FragColor=vec4(gold*glow,glow*.12); }` });

const wakeMaterial = () => new THREE.ShaderMaterial({ ...LAID_OVER, side: THREE.DoubleSide,
  uniforms: { level: { value: 0 }, time: { value: 0 }, gold: { value: new THREE.Color(CHAMPION_LIGHT.tip) }, violet: { value: new THREE.Color(CHAMPION_LIGHT.base) } },
  vertexShader: `attribute vec3 lie; varying vec3 vLie; varying float vNear; void main(){ vLie=lie; vec4 at=modelViewMatrix*vec4(position,1.); vNear=-at.z; gl_Position=projectionMatrix*at; }`,
  fragmentShader: `uniform float level, time; uniform vec3 gold, violet; varying vec3 vLie; varying float vNear; ${NOISE}
    void main(){
      // vLie.x: age 0 (at shoulders) .. 1 (faded tail); .y: -1..1 across ribbon; .z: speed surge 0..1
      float age=clamp(vLie.x,0.,1.), y=abs(vLie.y), surge=vLie.z;
      float streak=vn(vec2(age*4.8-time*3.6,vLie.y*4.5))*.6+vn(vec2(age*11.-time*6.4,vLie.y*11.))*.4;
      float edge=pow(max(0.,1.-y),1.65), tail=pow(max(0.,1.-age),1.55);
      float ribbon=edge*(.42+.58*streak)*tail;
      float core=exp(-y*y*14.)*pow(max(0.,1.-age),1.9)*(.7+.3*streak);
      float a=clamp((ribbon*.52+core*.68)*(0.55+0.55*surge),0.,1.)*level*smoothstep(.35,1.4,vNear);
      if(a<.005) discard;
      vec3 c=mix(violet,gold,clamp(core*1.15+streak*.28*(1.-age),0.,1.));
      gl_FragColor=vec4(c*a,a*.36);
    }` });

class RoyalWake {
  constructor(parent) {
    const n = WAKE.points, geometry = new THREE.BufferGeometry(), index = [];
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('lie', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < n - 1; i += 1) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    geometry.setIndex(index); geometry.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(geometry, wakeMaterial());
    this.mesh.name = 'ChampionWake'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false;
    this.samples = []; this.vel = new THREE.Vector3(); this.lastPos = null;
    parent.add(this.mesh);
  }
  update(pos, eye, dt, level, time, active) {
    if (!active || level < 0.04 || !pos) {
      this.samples.length = 0; this.lastPos = null; this.vel.set(0, 0, 0);
      this.mesh.visible = false; this.mesh.geometry.setDrawRange(0, 0); return 0;
    }
    if (this.lastPos && dt > 1e-4) {
      const moved = _a.copy(pos).sub(this.lastPos);
      if (moved.lengthSq() > 36) this.samples.length = 0;
      else this.vel.lerp(moved.multiplyScalar(1 / dt), Math.min(1, dt * 10));
    }
    this.lastPos = (this.lastPos ?? new THREE.Vector3()).copy(pos);
    const speed = this.vel.length();
    const surge = clamp01((speed - 6.5) / 8.5);
    for (const s of this.samples) s.age += dt;
    while (this.samples.length && this.samples[0].age >= WAKE.staySec) this.samples.shift();
    if (speed > 0.9) {
      const prev = this.samples[this.samples.length - 1];
      if (!prev || prev.p.distanceTo(pos) >= WAKE.minStep) {
        this.samples.push({ p: pos.clone(), age: 0, surge });
        if (this.samples.length > WAKE.points) this.samples.shift();
      } else {
        prev.p.copy(pos); prev.age = 0; prev.surge = surge;
      }
    }
    const len = this.samples.length;
    if (len < 2) { this.mesh.visible = false; this.mesh.geometry.setDrawRange(0, 0); return speed; }
    this.mesh.visible = true;
    const u = this.mesh.material.uniforms;
    u.level.value = level * smooth(speed / 4.2); u.time.value = time;
    const look = eye ? _b.set(eye.x, eye.y, eye.z) : _b.copy(pos).add(_c.set(0, 1.5, 4));
    const { position, lie } = this.mesh.geometry.attributes;
    for (let i = 0; i < len; i += 1) {
      const cur = this.samples[i], age = clamp01(cur.age / WAKE.staySec);
      const next = this.samples[Math.min(len - 1, i + 1)].p, prev = this.samples[Math.max(0, i - 1)].p;
      _w.copy(next).sub(prev); if (_w.lengthSq() < 1e-6) _w.set(0, 0, -1); _w.normalize();
      _side.copy(look).sub(cur.p).cross(_w); if (_side.lengthSq() < 1e-6) _side.set(0, 1, 0);
      const width = (WAKE.half + (WAKE.sprintHalf - WAKE.half) * cur.surge) * (1 - 0.55 * age);
      _side.normalize().multiplyScalar(width);
      for (const [k, s] of [[0, -1], [1, 1]]) {
        position.setXYZ(i * 2 + k, cur.p.x + _side.x * s, cur.p.y + _side.y * s, cur.p.z + _side.z * s);
        lie.setXYZ(i * 2 + k, age, s, cur.surge);
      }
    }
    position.needsUpdate = lie.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, (len - 1) * 6);
    return speed;
  }
  reset() { this.samples.length = 0; this.lastPos = null; this.vel.set(0, 0, 0); this.mesh.visible = false; this.mesh.geometry.setDrawRange(0, 0); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

const _w = new THREE.Vector3(), _side = new THREE.Vector3();

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const EMIT = ['chest', 'pauldron.L', 'pauldron.R', 'spine', 'forearm.L', 'hand.R', 'thigh.L', 'thigh.R', 'head'].map((name) => name.replace('.', ''));

// What is loose on the ground about him: it comes up off it while there is no sound, slowly, as though it weighed nothing;
// and has its weight back with the bell.
class Stones {
  constructor(count = 26) {
    this.mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x8d8577, roughness: 1, flatShading: true }), count); this.mesh.name = 'ChampionStones'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.castShadow = true;
    this.each = Array.from({ length: count }, (_, i) => { const a = i * 2.4 + Math.random() * 0.6, far = 0.75 + 1.9 * Math.sqrt((i + 0.5) / count); return { x: Math.cos(a) * far, z: Math.sin(a) * far, size: 0.014 + 0.036 * Math.random() ** 2, late: 0.2 + 0.4 * Math.random(), rate: 0.35 + 0.75 * Math.random(), spin: Math.random() * 6 }; });
  }
  set(scene, feet, early) {
    const bell = CHAMPION.passSec, since = scene?.since ?? (early ? 0 : 99); this.mesh.visible = Boolean(feet) && (early || (since > 0.2 && since < bell + 0.55)); if (!this.mesh.visible) return;
    this.each.forEach((s, i) => {
      const t = Math.max(0, Math.min(since, bell) - s.late), up = s.rate * t * t / (0.7 + t), fell = Math.max(0, since - bell), y = up - 4.9 * fell * fell, turn = s.spin + (y > 0 ? t * 0.9 : 0);
      _q.setFromEuler(_e.set(turn, turn * 0.7, 0)); this.mesh.setMatrixAt(i, _m.compose(_a.set(feet.x + s.x, feet.y + Math.max(0.004, y), feet.z + s.z), _q, _b.setScalar(t > 0 ? s.size * Math.min(1, t * 6) * (1 - smooth((fell - 0.35) / 0.2)) : 0)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

/** The champion's look on one drawn knight. parent: where what leaves him lives (the world). firstPerson: only the arms in view. */
// (light left behind the blade, gone to nothing at both of its long edges: it would end in a hard line in the air, and read as a sheet.
// In its picture, not its program: a program of its own would be made in the middle of the scene, and stop it for half a second)
let soft = null;
const softBand = () => {
  if (soft || typeof document === 'undefined') return soft;
  const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 4; const g = canvas.getContext('2d'); if (!g) return null;
  const across = g.createLinearGradient(0, 0, 64, 0); for (const [at, light] of [[0, 0], [0.3, 0.08], [0.55, 0.4], [0.76, 0.85], [0.88, 0.5], [1, 0]]) across.addColorStop(at, `rgba(255,255,255,${light})`);
  g.fillStyle = across; g.fillRect(0, 0, 64, 4); soft = new THREE.CanvasTexture(canvas); soft.colorSpace = THREE.SRGBColorSpace; return soft;
};

export class ChampionLook {
  constructor(instance, parent, { firstPerson = false, layer = null } = {}) {
    this.instance = instance; this.firstPerson = firstPerson; this.time = 0; this.due = 0; this.level = 0; this.live = []; this.meshes = []; this.bones = {}; this.drawn = 0;
    this.plate = gildMaterial(firstPerson ? 0.0025 : 0.01); this.steel = gildMaterial(firstPerson ? 0.002 : 0.006); this.aura = gildMaterial(firstPerson ? 0.01 : 0.06, true);
    const found = []; instance.root.traverse((o) => { if (o.isBone) this.bones[o.name.replace('.', '')] ??= o; if (o.isMesh && !/^(Tabard|WhiteFlag|PalmRune|InnerSkeleton|Visor|PieceGlow|Champion)/i.test(o.name) && (o.isSkinnedMesh || /^HeroSword/i.test(o.name)) && !o.material?.isShaderMaterial) found.push(o); });
    // Snapshot armor materials so we can polish them to porcelain-alabaster while Paragone is active and restore after.
    const seenMats = new Set(); this.porcelain = [];
    for (const mesh of found) {
      if (/^HeroSword/i.test(mesh.name)) continue;
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (!mat || seenMats.has(mat) || !mat.isMeshStandardMaterial || /visor|tabard|cloth/i.test(mat.name ?? '')) continue;
        seenMats.add(mat);
        this.porcelain.push({ mat, color: mat.color.clone(), roughness: mat.roughness, metalness: mat.metalness });
      }
    }
    for (const mesh of found) for (const material of /^HeroSword/i.test(mesh.name) ? [this.steel] : [this.plate, this.aura]) {
      let gild; roundOut(mesh.geometry);
      if (mesh.isSkinnedMesh) { gild = new THREE.SkinnedMesh(mesh.geometry, material); gild.bindMode = mesh.bindMode; gild.bind(mesh.skeleton, mesh.bindMatrix); } else gild = new THREE.Mesh(mesh.geometry, material);
      gild.name = 'ChampionGild'; gild.position.copy(mesh.position); gild.quaternion.copy(mesh.quaternion); gild.scale.copy(mesh.scale); gild.layers.mask = mesh.layers.mask; if (layer !== null) gild.layers.set(layer);
      gild.frustumCulled = false; gild.renderOrder = 7; gild.castShadow = gild.receiveShadow = false; gild.visible = false; mesh.parent.add(gild); this.meshes.push(gild);
    }
    if (!firstPerson) {
      this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), haloMaterial()); this.halo.name = 'ChampionHalo'; this.halo.frustumCulled = false; this.halo.renderOrder = 3; this.halo.visible = false; parent.add(this.halo);
      this.motes = new Motes(96); this.motes.mesh.visible = false; parent.add(this.motes.mesh);
      this.wake = new RoyalWake(parent);
      const blade = VORTEX_BLADES.thirdPerson; this.line = drawnBlade(instance, instance.sockets?.sword ?? null, blade);
      this.trail = createWhirlBlade(instance, { blade, trailParent: parent, fadeSeconds: 0.2, strength: 1.2, line: { foot: this.line.foot.clone().lerp(this.line.tip, 0.08), tip: this.line.foot.clone().lerp(this.line.tip, 1.14) }, pinch: 0.05 }); this.trail.tint(PASS_LIGHT); this.trail.mesh.name = 'ChampionTrail'; this.trail.mesh.material.map = softBand() ?? this.trail.mesh.material.map;
      const visor = instance.materials?.VisorGlow ?? []; this.visor = visor.map((material) => ({ material, color: material.color.clone(), emissive: material.emissive?.clone() ?? null }));
    }
    const blade = VORTEX_BLADES[firstPerson ? 'firstPerson' : 'thirdPerson'];
    const line = drawnBlade(instance, instance.sockets?.sword ?? null, blade);
    this.techTrail = createWhirlBlade(instance, { blade, trailParent: parent, fadeSeconds: 0.14,
      line: { foot: line.foot, tip: line.foot.clone().lerp(line.tip, techniqueScale) } });
    this.techTrail.tint(CHAMPION_LIGHT);
    this.sword = hangChampionSword(instance.root, parent, firstPerson ? { behind: 0.02, shed: 0.4, wide: 0.7, bright: 0.55 } : {});
    if (!firstPerson) { this.stones = new Stones(); parent.add(this.stones.mesh); }
    this.wipe = new THREE.Vector4(0, 0, 0, 1);
  }
  /** Each frame he is drawn. pb: the knight; feet: where he stands; ready: he may become him (all of it is drawn once, unseen, beforehand). */
  set(pb, nowSec, dt, feet = null, { ready = false, eye = null, hot = null } = {}) {
    const scene = championScene(pb, nowSec), want = championShare(pb, nowSec), turning = scene && scene.since >= PASS.from && scene.since < PASS.to;
    let been = scene && scene.since < PASS.from ? 0 : 1;
    if (turning && !this.firstPerson && feet) {
      const grip = this.instance.sockets.sword; grip.updateWorldMatrix(true, false); const foot = grip.localToWorld(_a.copy(this.line.foot)).toArray(), tip = grip.localToWorld(_b.copy(this.line.tip)).toArray();
      been = crossing(scene.since, eye ? [eye.x, eye.y, eye.z] : [feet.x, feet.y + 1.4, feet.z - 4], foot, tip, feet, scene.yaw);
    } else if (turning) been = scene.since < CHAMPION.passSec ? 0 : 1;
    const passing = Array.isArray(been);
    // (taken up at once, behind the blade; let go of slowly)
    const on = passing ? 1 : been === 0 ? 0 : turning ? 1 : want; this.level = on > this.level ? on : Math.max(on, this.level - dt / 0.6);
    this.time += dt; const flare = scene ? Math.exp(-Math.max(0, scene.since - CHAMPION.passSec) * 3.2) * smooth((scene.since - CHAMPION.passSec + 0.22) / 0.22) : 0;
    // (nothing of it has been drawn before the first of these: a few frames of it, too faint to see, while there is time)
    const early = ready && this.level <= 0 && this.drawn < 4; if (early) this.drawn += 1;
    const seen = this.level > 0.002 || early, level = early ? 0.0001 : this.level;
    if (!seen && !scene && !this.shown) return; this.shown = seen;
    if (passing) this.wipe.fromArray(been); else this.wipe.set(0, 0, 0, 1);
    const beat = 0.9 + 0.1 * Math.sin(this.time * 2.2);
    for (const [material, much] of [[this.plate, this.firstPerson ? 0.75 : 0.9], [this.steel, this.firstPerson ? 0.6 : 0.8], [this.aura, this.firstPerson ? 0.6 : 0.8]]) { const u = material.uniforms; u.level.value = level * much * beat; u.flare.value = flare * (material === this.steel ? 1 : 0.6); u.time.value = this.time; u.wipe.value.copy(this.wipe); }
    // (the sword he had takes light as he stands with it, and is the other one from when the bell sounds; and that goes
    // white, as it ends, and is the first again)
    const changed = scene ? scene.since > FLIP.from : this.level > 0.35, kindled = scene && !changed ? smooth((scene.since - 0.5) / 1.4) : 0;
    if (scene && !changed) { this.steel.uniforms.level.value = kindled; this.steel.uniforms.flare.value = kindled * 1.2; this.steel.uniforms.wipe.value.set(0, 0, 0, 1); }
    const technique = changed && pb.swordTechnique && !pb.looseSword && !pb.swordTechnique.reason;
    this.techTrail.set(Boolean(technique), nowSec, { dt });
    this.sword?.warm(early); this.sword?.take(changed);
    if (changed) { const cut = nowSec - (pb.attackStartedAt ?? -9), struck = cut >= 0 && cut < 0.6 ? Math.sin(Math.PI * Math.min(1, cut / 0.6)) : 0;
      // (what heats the steel for his strikes heats this, and is not laid over it in the other's shape: hotBlade.mjs)
      const burns = hot?.visible && this.sword ? hot.material.uniforms.heat.value : 0, drawn = burns ? Math.max(0, hot.scale.y / (hot.userData.long || hot.scale.y) - 1) : 0; if (burns) hot.visible = false;
      this.sword?.set({ eye, roll: scene ? passRoll(scene.since) : 0, drawn: technique ? 2 * ((bladeLength * techniqueScale) / CHAMPION_SWORD.reach - 1) : drawn, level: 1, blaze: Math.max(technique ? 0.85 : 0, 0.55 * struck, flare, burns), heat: Math.max(scene ? Math.exp(-Math.abs(scene.since - (FLIP.from + 0.3)) * 11) * 0.6 : 0, burns * 0.35, scene ? 0 : 1 - this.level) }, dt); }
    for (const mesh of this.meshes) mesh.visible = mesh.material === this.steel ? (seen || kindled > 0) && !(changed && this.sword) : seen;
    for (const p of this.porcelain ?? []) {
      p.mat.color.lerpColors(p.color, PORCELAIN, level * 0.88);
      p.mat.roughness = THREE.MathUtils.lerp(p.roughness, 0.2, level);
      p.mat.metalness = THREE.MathUtils.lerp(p.metalness, 0.14, level);
    }
    this.instance.setChampion?.(level, this.wipe);
    if (this.firstPerson) return;
    // (his visor when the blade is past his face)
    const eyes = this.bones.head, past = passing && eyes ? smooth((this.wipe.dot(_v4.set(...eyes.getWorldPosition(_c).toArray(), 1)) + 0.02) / 0.06) : 1;
    for (const v of this.visor) { v.material.color.lerpColors(v.color, VISOR.color, level * past); if (v.emissive) v.material.emissive.lerpColors(v.emissive, VISOR.emissive, level * past); }
    const heart = (this.bones.chest ?? this.instance.root).getWorldPosition(_c), arrived = scene ? smooth((scene.since - CHAMPION.passSec) / 0.35) : 1;
    this.halo.visible = seen; this.halo.position.copy(heart); this.halo.scale.setScalar(1.5 + 0.35 * flare); this.halo.material.uniforms.level.value = level * arrived * (0.34 * beat + 0.3 * flare); this.halo.material.uniforms.time.value = this.time;
    const act = championAct(pb, nowSec);
    const release = act && CHAMPION_FIRSTS[act.kind].blow;
    const trace = act && act.kind !== 'plunge' && act.since >= release - 0.14 && act.since <= release + 0.32;
    this.trail.set(Boolean((changed && (nowSec-pb.ultimateState?.champion?.volleyAt<.74 || act?.kind==="guard" || act?.kind==="spell")) || trace || (scene && scene.since >= FLIP.from + 0.32 && scene.since < 2.72)), nowSec, { dt });
    this.stones.set(scene, feet, early);
    const speed = this.wake?.update(heart, eye, dt, this.level * arrived, this.time, seen && !early) ?? 0;
    this.#motes(dt, this.level * arrived, flare, speed, this.wake?.vel ?? null); this.motes.mesh.visible = seen;
  }
  /** He is not drawn for a while (my own body, once I have my own eyes back): nothing that had left him is either. */
  aside() {
    this.live.length = 0; for (const thing of [this.halo, this.motes?.mesh, this.stones?.mesh, this.trail?.mesh, this.wake?.mesh]) if (thing) thing.visible = false;
    this.techTrail?.reset(); this.trail?.reset?.(); this.wake?.reset?.(); this.sword?.take(false);
  }
  // gold and royal violet streaming off him as he rises and strides
  #motes(dt, level, flare, speed = 0, vel = null) {
    const rush = clamp01(speed / 13);
    this.due += dt * (16 + 46 * rush + 90 * flare) * level; const dir = () => Math.random() * 2 - 1;
    while (this.due > 1) {
      this.due -= 1; if (this.live.length > 90) break; const bone = this.bones[EMIT[Math.floor(Math.random() * EMIT.length)]]; if (!bone) continue;
      const violet = rush > 0.25 && Math.random() < 0.42;
      const vx = dir() * 0.22 * (1 + 4 * flare) - (vel ? vel.x * 0.14 : 0);
      const vz = dir() * 0.22 * (1 + 4 * flare) - (vel ? vel.z * 0.14 : 0);
      this.live.push({ p: bone.getWorldPosition(new THREE.Vector3()).add(_a.set(dir(), dir(), dir()).multiplyScalar(0.22)), v: new THREE.Vector3(vx, 0.35 + Math.random() * 0.55, vz), age: 0, ttl: 0.7 + Math.random() * 0.75, size: (violet ? 0.008 : 0.006) + Math.random() * 0.007, violet });
    }
    this.motes.begin();
    this.live = this.live.filter((m) => { m.age += dt; if (m.age >= m.ttl) return false; m.p.addScaledVector(m.v, dt); const k = m.age / m.ttl, c = m.violet ? VIOLET : GOLD; this.motes.put(m.p, _b.copy(m.v).multiplyScalar(0.03 + 0.05 * rush), m.size, Math.min(1, k * 6) * (1 - k) * (1.15 + 0.3 * rush), c.r, c.g, c.b); return true; });
    this.motes.end();
  }
  dispose() {
    for (const mesh of this.meshes) mesh.removeFromParent(); this.plate.dispose(); this.steel.dispose(); this.aura.dispose(); this.instance.setChampion?.(0, null);
    for (const p of this.porcelain ?? []) { p.mat.color.copy(p.color); p.mat.roughness = p.roughness; p.mat.metalness = p.metalness; }
    for (const v of this.visor ?? []) { v.material.color.copy(v.color); if (v.emissive) v.material.emissive.copy(v.emissive); }
    this.techTrail.dispose(); this.sword?.dispose(); this.stones?.dispose(); this.wake?.dispose();
    if (this.halo) { this.halo.removeFromParent(); this.halo.geometry.dispose(); this.halo.material.dispose(); } this.motes?.dispose(); this.trail?.dispose();
  }
}
const _v4 = new THREE.Vector4();

// Shared procedural canvas texture for the persistent royal purple-and-gold Plunge emblem decal.
let emblemTex = null;
function makeEmblemTexture() {
  if (emblemTex || typeof document === 'undefined') return emblemTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); if (!g) return null;
  const cx = 128, cy = 128;
  const rad = g.createRadialGradient(cx, cy, 8, cx, cy, 124);
  rad.addColorStop(0, 'rgba(255,214,108,0.55)');
  rad.addColorStop(0.32, 'rgba(138,44,238,0.45)');
  rad.addColorStop(0.75, 'rgba(104,24,198,0.22)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rad; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,220,120,0.92)'; g.lineWidth = 4;
  g.beginPath(); g.arc(cx, cy, 102, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(176,102,255,0.85)'; g.lineWidth = 3;
  g.beginPath(); g.arc(cx, cy, 78, 0, Math.PI * 2); g.stroke();
  // 8-point royal star crest inside
  g.strokeStyle = 'rgba(255,228,148,0.95)'; g.lineWidth = 3;
  for (let i = 0; i < 8; i += 1) {
    const a = i * Math.PI / 4, r1 = i % 2 ? 32 : 22, r2 = i % 2 ? 78 : 102;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke();
  }
  emblemTex = new THREE.CanvasTexture(c); emblemTex.colorSpace = THREE.SRGBColorSpace;
  return emblemTex;
}

// Bake turbulent density once. A second, offset density sample shades
// each fold from above. Independent rotations keep adjacent rolls distinct.
function smokeCloud() {
  const n = 192, canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d'), pixels = ctx.createImageData(n, n);
  const lattice = Float32Array.from({ length: 4096 }, () => Math.random() - 0.5);
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j);
    const row = k => lattice[(i + k * 64) & 4095] * (1 - u) + lattice[(i + 1 + k * 64) & 4095] * u;
    return row(j) * (1 - v) + row(j + 1) * v;
  };
  const field = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = 2*x/n - 1, v = 2*y/n - 1;
    const a = 4*u + noise(3*u, 3*v), b = 4*v + noise(3*v, 3*u + 8);
    let density = 1 - Math.hypot(u, v);
    for (let f = 1; f <= 16; f *= 2) density += noise(a*f, b*f) * 0.65 / f;
    field[y*n + x] = density;
  }
  for (let i = 0; i < field.length; i++) {
    const d = field[i], rim = Math.min(i%n, n-1-i%n, Math.floor(i/n), n-1-Math.floor(i/n));
    const shade = clamp01(0.68 + 0.95 * (d - (field[i-6*n-3] ?? d)) + 0.2*d);
    pixels.data.fill(255 * shade, i*4, i*4+3);
    pixels.data[i*4+3] = 255 * smooth(d / 0.55) * smooth(rim / 24);
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Visuals for the Paragone Plunge Exemplify: hover twinkle, descending purple-gold beam, dust plumes, and persistent ground emblem. */
export class ChampionPlungeVfx {
  constructor(parent) {
    this.parent = parent;
    this.beams = [];
    this.dust = [];
    this.rings = [];
    this.domes=[];
    this.emblems = new Map();
    this.smoke = typeof document === 'undefined' ? null : smokeCloud();
    this.ringGeo = new THREE.RingGeometry(0.65, 1.0, 36);
  }
  beginAct(event) {
    if (!event?.from || !Number.isFinite(event.groundY)) return;
    const x = event.from.x, z = event.from.z, groundY = event.groundY, hoverY = event.hoverY ?? groundY + 4.4;
    const group = new THREE.Group();
    const star = new THREE.Sprite(new THREE.SpriteMaterial({
      map: starTexture(), color: 0xffe49e, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    star.renderOrder = 15;
    star.position.set(x, hoverY + 1.0, z);
    const beamH = Math.max(1, hoverY - groundY + 3.5);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.86, beamH, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x7623ff, transparent: true, opacity: 0, blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: false }),
    );
    beam.position.set(x, groundY + beamH * 0.5, z);
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.47, beamH, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffba20, transparent: true, opacity: 0, blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: false }),
    );
    core.renderOrder = 2;
    core.position.copy(beam.position);
    group.add(star, beam, core);
    this.parent.add(group);
    this.beams.push({ group, star, beam, core, groundY, hoverY, beamH, at: event.at, age: 0, ttl: CHAMPION_FIRSTS.plunge.drop + 0.18 });
  }
  impact(event) {
    const p = event?.point; if (!p) return;
    const radius = event.radius ?? 5.5;
    const dropBonus = Math.min(1, Math.max(0, ((event.dropHeight ?? 4.4) - 4.4) / 10));
    const scale = 1 + dropBonus * 0.45;
    // Fast expanding ground shockwave ring (royal violet + bright gold edge)
    for (const [color, speed, op] of [[0xffe296, 1.0, 0.92], [0x9c42ff, 0.78, 0.72]]) {
      const rMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
      const ring = new THREE.Mesh(this.ringGeo, rMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, p.y + 0.08, p.z);
      ring.scale.setScalar(0.5);
      ring.renderOrder = 6;
      this.parent.add(ring);
      this.rings.push({ mesh: ring, age: 0, ttl: 0.56 / speed, target: radius * 2.25 * (speed > 0.9 ? 1.0 : 0.85), op });
    }
    // Heavy billowing smoke & dust plume erupting outward and upward from the slam
    // The low camera backs away with jump height. Drive the leading roll
    // far enough to reach its foreground, with a slower column behind it.
    const distance = Math.max(3, (event.dropHeight ?? 4.4) * 0.75);
    for (let i = 0; i < 60; i++) {
      const a = i * 2.4 + Math.random() * 0.12;
      const inner = i % 3 === 0;
      const reach = distance * (inner ? 0.23 : 0.72 + Math.random() * 0.16);
      const color = i % 5 < 2 ? 0xffcb49 : i % 2 === 0 ? 0xba82ff : 0x782ed0;
      const mat = new THREE.SpriteMaterial({ map: this.smoke, color, rotation: a, depthWrite: false });
      const mesh = new THREE.Sprite(mat);
      mesh.renderOrder = 9;
      this.parent.add(mesh);
      this.dust.push({ mesh, origin: p, angle: a, at: event.at, age: 0,
        dx: Math.cos(a) * reach, dz: Math.sin(a) * reach,
        rise: (inner ? 3.4 : 0.6 + Math.random() * 1.4) * scale,
        ttl: 0.42 + Math.random() * 0.22, size: distance * (0.58 + Math.random() * 0.42) });
    }
  }
  emblem(event) {
    const p=event.point,radius=event.radius;
    // Each footprint has its own lifetime, even under a second seal.
    this.clear(event.playerId);
    const mat = new THREE.MeshBasicMaterial({ map: makeEmblemTexture(), color: 0xffffff, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(p.x, p.y + 0.04, p.z);
    mesh.renderOrder = 4;
    this.parent.add(mesh);
    const crown=new THREE.Group();
    const gem=new THREE.OctahedronGeometry(.13);
    const edge=new THREE.MeshBasicMaterial({color:0xffdc74,transparent:true,depthWrite:false});
    for (let i=0;i<12;i++) {
      const spike=new THREE.Mesh(gem,edge), angle=i*Math.PI/6;
      spike.position.set(radius*.82*Math.cos(angle),.3,radius*.82*Math.sin(angle));
      spike.scale.y=i%3===0 ? 3 : 1.5;
      crown.add(spike);
    }
    crown.position.copy(mesh.position);
    this.parent.add(crown);
    this.emblems.set(event.playerId, { mesh,crown,gem,edge, until: event.until ?? Infinity, age: 0 });
  }
  /** Lighter expanding ring + low dust burst for a downward Paragone bolt hitting the ground (no beam or emblem). */
  boltSlam(event) {
    const p = event?.point; if (!p) return;
    const radius = event.radius ?? 2.6;
    const power = clamp01(event.power ?? 0.5);
    if (event.type==='championBoltSlam') {
      const dome=new THREE.Group();
      for (let i=0;i<8;i++) {
        const rim=new THREE.Mesh(new THREE.TorusGeometry(1,.015+i*.002,5,48,Math.PI),
          new THREE.MeshBasicMaterial({color:i%3?0xbc6dff:0xffed99,transparent:true,depthWrite:false}));
        rim.rotation.y=i*Math.PI/8;
        dome.add(rim);
      }
      dome.position.copy(p);
      this.parent.add(dome);
      this.domes.push({dome,radius,age:0});
    }
    const ringOp = 0.46 + 0.34 * power;
    for (const [color, speed, op] of [[0xffe296, 1.0, ringOp], [0x9c42ff, 0.82, ringOp * 0.78]]) {
      const rMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
      const ring = new THREE.Mesh(this.ringGeo, rMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, p.y + 0.06, p.z);
      ring.scale.setScalar(0.35);
      ring.renderOrder = 6;
      this.parent.add(ring);
      this.rings.push({ mesh: ring, age: 0, ttl: (0.32 + 0.14 * power) / speed, target: radius * (speed > 0.9 ? 1.05 : 0.88), op });
    }
    if (!this.smoke) return;
    const count = Math.round(18 + 16 * power);
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.25;
      const reach = radius * (0.62 + Math.random() * 0.35);
      const color = i % 3 === 0 ? 0xffcb49 : i % 2 === 0 ? 0xba82ff : 0x782ed0;
      const mat = new THREE.SpriteMaterial({ map: this.smoke, color, rotation: a, depthWrite: false });
      const mesh = new THREE.Sprite(mat);
      mesh.renderOrder = 8;
      this.parent.add(mesh);
      this.dust.push({ mesh, origin: p, angle: a, at: event.at, age: 0,
        dx: Math.cos(a) * reach, dz: Math.sin(a) * reach,
        rise: (0.35 + Math.random() * 0.55) * (0.7 + 0.6 * power),
        ttl: 0.28 + Math.random() * 0.16, size: (0.75 + 0.65 * power) * (0.75 + Math.random() * 0.4) });
    }
  }
  update(dt, nowSec) {
    this.beams = this.beams.filter((b) => {
      b.age = Number.isFinite(b.at) ? nowSec - b.at : b.age + dt; if (b.age >= b.ttl) { b.group.removeFromParent(); b.star.material.dispose(); b.beam.geometry.dispose(); b.beam.material.dispose(); b.core.geometry.dispose(); b.core.material.dispose(); return false; }
      const p = CHAMPION_FIRSTS.plunge;
      const fall = clamp01((b.age - p.twinkle) / (p.drop - p.twinkle));
      const length = (b.hoverY - b.groundY) * fall ** 2;
      const tw = (0.58 + 0.42 * Math.cos((b.age - 0.55) * 23)) * (1 - fall);
      b.star.position.y = b.hoverY + 1.65 - length;
      b.star.scale.setScalar(2 + tw * 4); b.star.material.opacity = tw;
      const bt = clamp01(fall * 4) * (1 - clamp01((b.age - p.drop) / 0.18));
      b.beam.material.opacity = bt * 0.65; b.core.material.opacity = bt * 0.85;
      b.beam.position.y = b.core.position.y = b.hoverY + 1 - length / 2 + 1.75 * bt;
      b.beam.scale.y = b.core.scale.y = (length + 3.5 * bt) / b.beamH;
      return true;
    });
    this.domes=this.domes.filter(d=>{
      d.age+=dt;
      const t=clamp01(d.age/.43), width=d.radius*(1-(1-t)**3);
      d.dome.scale.set(width,.1+d.radius*.6*Math.sin(t*Math.PI),width);
      for (const rib of d.dome.children) {
        rib.material.opacity=(1-t*t)*.84;
        if (t>=1) { rib.geometry.dispose(); rib.material.dispose(); }
      }
      if (t>=1) d.dome.removeFromParent();
      return t<1;
    });
    this.rings = this.rings.filter((r) => {
      r.age += dt; if (r.age >= r.ttl) { r.mesh.removeFromParent(); r.mesh.material.dispose(); return false; }
      const k = r.age / r.ttl, ease = 1 - (1 - k) * (1 - k);
      r.mesh.scale.setScalar(0.5 + (r.target - 0.5) * ease);
      r.mesh.material.opacity = r.op * (1 - k);
      return true;
    });
    this.dust = this.dust.filter((d) => {
      d.age = Number.isFinite(d.at) ? Math.max(0, nowSec - d.at) : d.age + dt;
      if (d.age >= d.ttl) { d.mesh.removeFromParent(); d.mesh.material.dispose(); return false; }
      const k = d.age / d.ttl, out = 1 - Math.exp(-14 * d.age);
      d.mesh.position.set(d.origin.x + d.dx * out, d.origin.y + 0.16 + d.rise * k, d.origin.z + d.dz * out);
      d.mesh.material.rotation = d.angle + Math.sign(d.dx) * k * (2.5 - k);
      d.mesh.scale.setScalar(d.size * (0.12 + 1.2 * Math.sqrt(k)));
      d.mesh.material.opacity = 0.98 * (1 - smooth((k - 0.32) / 0.66));
      return true;
    });
    for (const [id, em] of [...this.emblems.entries()]) {
      em.age += dt;
      if (nowSec >= em.until) { this.clear(id); continue; }
      const left = em.until - nowSec;
      const fade = left < 0.8 ? clamp01(left / 0.8) : 1;
      em.mesh.material.opacity = (0.72 + 0.14 * Math.sin(em.age * 2.6)) * fade;
      em.mesh.rotation.z += dt * 0.08;
      em.crown.rotation.y=em.age*.25;
      em.crown.position.y=em.mesh.position.y+.17+.1*Math.sin(em.age*4);
      em.edge.opacity=fade*(.82+.18*Math.cos(em.age*4));
    }
  }
  clear(playerId) {
    const em = this.emblems.get(playerId); if (!em) return;
    em.crown.removeFromParent(); em.gem.dispose(); em.edge.dispose();
    em.mesh.removeFromParent(); em.mesh.geometry.dispose(); em.mesh.material.dispose();
    this.emblems.delete(playerId);
  }
  dispose() {
    for (const {dome} of this.domes) {
      dome.removeFromParent();
      for (const rib of dome.children) {rib.geometry.dispose();rib.material.dispose();}
    }
    this.domes=[];
    for (const id of [...this.emblems.keys()]) this.clear(id);
    for (const b of this.beams) { b.group.removeFromParent(); b.star.material.dispose(); b.beam.geometry.dispose(); b.beam.material.dispose(); b.core.geometry.dispose(); b.core.material.dispose(); }
    for (const d of this.dust) { d.mesh.removeFromParent(); d.mesh.material.dispose(); }
    for (const r of this.rings) { r.mesh.removeFromParent(); r.mesh.material.dispose(); }
    this.beams = []; this.dust = []; this.rings = []; this.smoke?.dispose(); this.ringGeo.dispose();
  }
}
