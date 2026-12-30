// The champion (shared/src/champion.mjs) as he is seen: cloth and visor purple, and the gold he is lit with, in the world
// and on the arms in view. How he comes to be him is championFilm.mjs.
import * as THREE from 'three';
import { CHAMPION, championOf, championScene } from '../../shared/src/champion.mjs';
import { PASS, crossing } from './championFilm.mjs';
import { Motes } from './elementKit.mjs';
import { LAID_OVER } from '../worlds/fireKit.mjs';
import { drawnBlade } from './chivalryBlade.mjs';
import { VORTEX_BLADES } from './vortexBlade.mjs';
import { createWhirlBlade } from './whirlBlade.mjs';
import { hangChampionSword } from './championBlade.mjs';

const clamp01 = (v) => Math.max(0, Math.min(1, v)), smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
export const CHAMPION_GOLD = 0xffbe3c;
const GOLD = new THREE.Color(CHAMPION_GOLD), PALE = new THREE.Color(0xfff0be), VISOR = { color: new THREE.Color(0.1, 0.02, 0.2), emissive: new THREE.Color(0.34, 0.05, 0.62) };
// (what hangs in the air behind the blade as it is lifted: gold off the steel, and violet as it cools)
export const PASS_LIGHT = Object.freeze({ tip: 0xffd873, base: 0xffa81e, wake: 0x7a22ee });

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
    for (const mesh of found) for (const material of /^HeroSword/i.test(mesh.name) ? [this.steel] : [this.plate, this.aura]) {
      let gild; roundOut(mesh.geometry);
      if (mesh.isSkinnedMesh) { gild = new THREE.SkinnedMesh(mesh.geometry, material); gild.bindMode = mesh.bindMode; gild.bind(mesh.skeleton, mesh.bindMatrix); } else gild = new THREE.Mesh(mesh.geometry, material);
      gild.name = 'ChampionGild'; gild.position.copy(mesh.position); gild.quaternion.copy(mesh.quaternion); gild.scale.copy(mesh.scale); gild.layers.mask = mesh.layers.mask; if (layer !== null) gild.layers.set(layer);
      gild.frustumCulled = false; gild.renderOrder = 7; gild.castShadow = gild.receiveShadow = false; gild.visible = false; mesh.parent.add(gild); this.meshes.push(gild);
    }
    if (!firstPerson) {
      this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), haloMaterial()); this.halo.name = 'ChampionHalo'; this.halo.frustumCulled = false; this.halo.renderOrder = 3; this.halo.visible = false; parent.add(this.halo);
      this.motes = new Motes(70); this.motes.mesh.visible = false; parent.add(this.motes.mesh);
      const blade = VORTEX_BLADES.thirdPerson; this.line = drawnBlade(instance, instance.sockets?.sword ?? null, blade);
      this.trail = createWhirlBlade(instance, { blade, trailParent: parent, fadeSeconds: 0.2, strength: 1.2, line: { foot: this.line.foot.clone().lerp(this.line.tip, 0.08), tip: this.line.foot.clone().lerp(this.line.tip, 1.14) }, pinch: 0.05 }); this.trail.tint(PASS_LIGHT); this.trail.mesh.name = 'ChampionTrail'; this.trail.mesh.material.map = softBand() ?? this.trail.mesh.material.map;
      const visor = instance.materials?.VisorGlow ?? []; this.visor = visor.map((material) => ({ material, color: material.color.clone(), emissive: material.emissive?.clone() ?? null }));
    }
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
    const changed = this.level > 0.35 && (!scene || scene.since >= CHAMPION.passSec), kindled = scene && !changed ? smooth((scene.since - 0.5) / 1.4) : 0;
    if (scene && !changed) { this.steel.uniforms.level.value = kindled; this.steel.uniforms.flare.value = kindled * 1.2; this.steel.uniforms.wipe.value.set(0, 0, 0, 1); }
    this.sword?.warm(early); this.sword?.take(changed);
    if (changed) { const cut = nowSec - (pb.attackStartedAt ?? -9), struck = cut >= 0 && cut < 0.6 ? Math.sin(Math.PI * Math.min(1, cut / 0.6)) : 0;
      // (what heats the steel for his strikes heats this, and is not laid over it in the other's shape: hotBlade.mjs)
      const burns = hot?.visible && this.sword ? hot.material.uniforms.heat.value : 0, drawn = burns ? Math.max(0, hot.scale.y / (hot.userData.long || hot.scale.y) - 1) : 0; if (burns) hot.visible = false;
      this.sword?.set({ drawn, level: 1, blaze: Math.max(0.55 * struck, flare, burns), heat: Math.max(scene ? Math.exp(-Math.max(0, scene.since - CHAMPION.passSec) * 11) * 0.6 : 0, burns * 0.35, scene ? 0 : 1 - this.level) }, dt); }
    for (const mesh of this.meshes) mesh.visible = mesh.material === this.steel ? (seen || kindled > 0) && !(changed && this.sword) : seen;
    this.instance.setChampion?.(level, this.wipe);
    if (this.firstPerson) return;
    // (his visor when the blade is past his face)
    const eyes = this.bones.head, past = passing && eyes ? smooth((this.wipe.dot(_v4.set(...eyes.getWorldPosition(_c).toArray(), 1)) + 0.02) / 0.06) : 1;
    for (const v of this.visor) { v.material.color.lerpColors(v.color, VISOR.color, level * past); if (v.emissive) v.material.emissive.lerpColors(v.emissive, VISOR.emissive, level * past); }
    const heart = (this.bones.chest ?? this.instance.root).getWorldPosition(_c), arrived = scene ? smooth((scene.since - CHAMPION.passSec) / 0.35) : 1;
    this.halo.visible = seen; this.halo.position.copy(heart); this.halo.scale.setScalar(1.5 + 0.35 * flare); this.halo.material.uniforms.level.value = level * arrived * (0.34 * beat + 0.3 * flare); this.halo.material.uniforms.time.value = this.time;
    this.trail.set(Boolean(scene && scene.since >= PASS.from + 0.1 && scene.since < 2.72), nowSec, { dt });
    this.stones.set(scene, feet, early);
    this.#motes(dt, this.level * arrived, flare); this.motes.mesh.visible = seen;
  }
  /** He is not drawn for a while (my own body, once I have my own eyes back): nothing that had left him is either. */
  aside() {
    this.live.length = 0; for (const thing of [this.halo, this.motes?.mesh, this.stones?.mesh, this.trail?.mesh]) if (thing) thing.visible = false;
    this.trail?.reset?.(); this.sword?.take(false);
  }
  // gold going up off him, slowly
  #motes(dt, level, flare) {
    this.due += dt * (16 + 90 * flare) * level; const dir = () => Math.random() * 2 - 1;
    while (this.due > 1) {
      this.due -= 1; if (this.live.length > 65) break; const bone = this.bones[EMIT[Math.floor(Math.random() * EMIT.length)]]; if (!bone) continue;
      this.live.push({ p: bone.getWorldPosition(new THREE.Vector3()).add(_a.set(dir(), dir(), dir()).multiplyScalar(0.2)), v: new THREE.Vector3(dir() * 0.22 * (1 + 4 * flare), 0.45 + Math.random() * 0.5, dir() * 0.22 * (1 + 4 * flare)), age: 0, ttl: 0.9 + Math.random() * 0.8, size: 0.006 + Math.random() * 0.007 });
    }
    this.motes.begin();
    this.live = this.live.filter((m) => { m.age += dt; if (m.age >= m.ttl) return false; m.p.addScaledVector(m.v, dt); const k = m.age / m.ttl; this.motes.put(m.p, _b.copy(m.v).multiplyScalar(0.03), m.size, Math.min(1, k * 6) * (1 - k) * 1.2, GOLD.r, GOLD.g, GOLD.b); return true; });
    this.motes.end();
  }
  dispose() {
    for (const mesh of this.meshes) mesh.removeFromParent(); this.plate.dispose(); this.steel.dispose(); this.aura.dispose(); this.instance.setChampion?.(0, null);
    for (const v of this.visor ?? []) { v.material.color.copy(v.color); if (v.emissive) v.material.emissive.copy(v.emissive); }
    this.sword?.dispose(); this.stones?.dispose();
    if (this.halo) { this.halo.removeFromParent(); this.halo.geometry.dispose(); this.halo.material.dispose(); } this.motes?.dispose(); this.trail?.dispose();
  }
}
const _v4 = new THREE.Vector4();
