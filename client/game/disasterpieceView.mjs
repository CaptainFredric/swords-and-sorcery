// A Disasterpiece (shared/src/disasterpiece.mjs) as it is seen: the backdrop he shows himself against, for himself; and
// for everyone, his body doing it and each element alight in its own part of him. What he does and where it is watched
// from is disasterpieceFilm.mjs; every blow, trail and field is the Disaster's own (OneHitLiveEffects and the rest).
import * as THREE from 'three';
import { PIECE, pieceAura, pieceLeft, pieceOf, pieceScene } from '../../shared/src/disasterpiece.mjs';
import { DING, blowAt, cameraAt, footfalls, performanceAt, posed, shatterAt } from './disasterpieceFilm.mjs';
import { limbShown } from './pieceLimbView.mjs';
import { LIMBS } from '../../shared/src/pieceLimbs.mjs';
import { ELEMENT_LOOKS, Motes } from './elementKit.mjs';
import { LAID_OVER } from '../worlds/fireKit.mjs';

const clamp01 = (v) => Math.max(0, Math.min(1, v)), smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const linear = (hex) => new THREE.Color(hex), ORDER = PIECE.order;

/** How alight each element is `since` it began: [{ level (0, 0.5 Half, 1 Full, coming up), flare (just lit: 1..0) }], in PIECE.order. */
export function lights(beats, since) {
  const all = beats.burst === null ? -1 : since - beats.burst, off = all < 0 ? 0 : 0.42 * Math.min(1, all / 0.07) * Math.exp(-all * 4); // (all five going off together)
  return ORDER.map((element) => {
    const one = beats.tense.find((t) => t.element === element); if (!one) return { level: 0, flare: 0 };
    const age = since - one.at - one.sec * DING; // (half first, and then the rest of it)
    if (age < 0) return { level: 0, flare: 0 };
    return { level: 0.5 * smooth(age / 0.12) + (one.full ? 0.5 * smooth((age - 0.1) / 0.22) : 0), flare: Math.max(off, Math.min(1, age / 0.07) * Math.exp(-age * 4.5)) };
  });
}

// --- his body ---------------------------------------------------------------------------------------------------------
/** What a knight in the middle of one is doing: { ...performanceAt's, yaw, stage } or null when his body is his own. stage: whether it is watched on the backdrop. limb: the last blow of a limb he is known to have begun ({ move, at, was }). */
export function pieceShown(pb, nowSec, { stage = false, limb = null } = {}) {
  const piece = pieceOf(pb); if (!piece) return null;
  const scene = pieceScene(pb, nowSec);
  if (scene) return { ...performanceAt(scene.beats, scene.since, { stage: stage && scene.since < scene.beats.cut }), yaw: scene.yaw, scene };
  const state = pb.ultimateState, air = pb.grounded === false && piece.tiers.gale === 2;
  if (state.phase === 'startup') return blowAt({ since: nowSec - state.startedAt, sec: air ? PIECE.clapSec : PIECE.slamSec, air, held: Number.isFinite(state.teleportHoldAt) && !state.teleportReleased });
  const thrown = limb && limb.at >= (piece.auraAt ?? -Infinity) ? limbShown(limb.move, nowSec - limb.at, limb.was) : null; if (thrown) return thrown;
  if (state.oneHit?.form === 'plunge') return { body: blowAt({ since: 0.4, sec: 1 }).body, only: 1, up: 0 };
  return state.oneHit && piece.used > 1 ? blowAt({ since: 0, sec: 1, after: nowSec - piece.auraAt, air: state.oneHit.form === 'aerial' }) : null;
}
/** ...laid over whatever his body was to do (a plan for SpellbladeAnimator.apply). */
export function piecePose(plan, shown) {
  const only = shown.only ?? 1, pose = posed(shown.body, only, shown.fist ?? 1);
  if (shown.clip && (shown.scene ? shown.scene.since < shown.scene.beats.blow + 0.2 : only > 0.35)) Object.assign(plan, { clip: shown.clip, time: shown.time, loop: false, layers: null, concurrent: null, planted: false, turn: 0 });
  Object.assign(plan.motion, { crouch: Math.max(pose.crouch, (plan.motion.crouch ?? 0) * (1 - only)), airFlex: (plan.motion.airFlex ?? 0) * (1 - only),
    extra: [...(shown.scene ? [] : plan.motion.extra ?? []), ...pose.turns], solve: only > 0.01 ? pose.solve : plan.motion.solve ?? null });
}

/** How far down he has to come for his boots to be on the ground (his feet apart, his legs reach less far). After apply(). */
export const footing = (instance) => -(instance?.animator?.soleHeight?.() ?? 0);

// --- alight -----------------------------------------------------------------------------------------------------------
// which part of him a bone is, and whether it is the far half of it (Half: only the far half is alight)
const NEARER = /^(upper_arm|clavicle|pauldron|thigh|knee|spine|neck)/;
function partOf(name) {
  const side = /\.?([LR])$/.exec(name)?.[1] /* (the loader takes the dot out of a bone's name) */, arm = /^(upper_arm|forearm|hand|finger|thumb|elbow|fist|pauldron|clavicle)/.test(name), leg = /^(thigh|shin|foot|ankle|knee)/.test(name);
  const part = side && arm ? `arm.${side}` : side && leg ? `leg.${side}` : /^(chest|spine)$/.test(name) ? 'chest' : null;
  const i = part ? ORDER.findIndex((element) => PIECE.part[element] === part) : -1;
  return i < 0 ? null : [i + 1, NEARER.test(name) ? 1 : 0];
}
const parted = new WeakMap(); // (one for every knight cut from the same model)
function partedGeometry(mesh) {
  if (parted.has(mesh.geometry)) return parted.get(mesh.geometry);
  const { skinIndex, skinWeight, position, normal } = mesh.geometry.attributes, parts = mesh.skeleton.bones.map((bone) => partOf(bone.name)), own = new Float32Array(position.count * 2); let any = false;
  for (let i = 0; i < position.count; i += 1) { let best = 0, k = 0; for (let n = 0; n < 4; n += 1) if (skinWeight.getComponent(i, n) > best) { best = skinWeight.getComponent(i, n); k = skinIndex.getComponent(i, n); } const p = parts[k]; if (p) { own[i * 2] = p[0]; own[i * 2 + 1] = p[1]; any = true; } }
  let g = null;
  if (any && normal) { g = new THREE.BufferGeometry(); if (mesh.geometry.index) g.setIndex(mesh.geometry.index); Object.entries({ position, normal, skinIndex, skinWeight }).forEach(([k, a]) => g.setAttribute(k, a)); g.setAttribute('aPart', new THREE.BufferAttribute(own, 2)); g.boundingSphere = mesh.geometry.boundingSphere; }
  parted.set(mesh.geometry, g); return g;
}
const COLOURS = ORDER.map((element) => ELEMENT_LOOKS[element]);
const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
  float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}`;
// (on plate the fire is more orange than it is in the air, and steel brighter: they have the armour's own colours to be told from)
const ON_HIM = COLOURS.map((c, i) => linear({ fire: 0xffa038, steel: 0xeaf1fb }[ORDER[i]] ?? c.body));
const glowMaterial = () => new THREE.ShaderMaterial({ ...LAID_OVER, uniforms: { lit: { value: ORDER.map(() => new THREE.Vector2()) }, body: { value: ON_HIM }, light: { value: COLOURS.map((c) => linear(c.light)) }, time: { value: 0 } },
  vertexShader: `#include <common>
    #include <skinning_pars_vertex>
    attribute vec2 aPart; uniform vec2 lit[5]; uniform vec3 body[5], light[5]; uniform float time; varying vec3 vBody, vLight, vNormal2, vEye; varying float vLit, vPart; varying vec3 vAt;
    void main(){
      int n=int(aPart.x+.5)-1; vec2 l=n<0?vec2(0.):lit[n]; float on=aPart.y>.5?clamp(l.x*2.-1.,0.,1.):clamp(l.x*2.,0.,1.);
      vLit=on*(.62+1.1*l.y); vPart=aPart.x; vAt=position;
      if(n<0||vLit<.01){gl_Position=vec4(2.,2.,2.,1.);return;}
      vBody=body[n]; vLight=light[n];
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vNormal2=normalize(normalMatrix*objectNormal); transformed+=normalize(objectNormal)*(.012+.02*l.y);
      vec4 at=modelViewMatrix*vec4(transformed,1.); vEye=-at.xyz; gl_Position=projectionMatrix*at;
    }`,
  fragmentShader: `varying vec3 vBody, vLight, vNormal2, vEye; varying float vLit, vPart; varying vec3 vAt; uniform float time; ${NOISE}
    void main(){
      float rim=pow(1.-abs(dot(normalize(vNormal2),normalize(vEye))),1.6); vec2 p=vec2(vAt.x*7.+vAt.z*5.,vAt.y*8.);
      // (each is its own stuff: flames going up, cracked ice, a branching current, streaks of wind, a sheen going over plate)
      float n=vPart<1.5?smoothstep(.42,.72,fb(p*.8+vec2(0.,-time*2.6))):vPart<2.5?smoothstep(.5,.62,vn(floor(p*1.4)+3.))*.8+.15:
        vPart<3.5?1.-smoothstep(0.,.09,abs(fb(p*.55+vec2(time*.5,-time*.3))-.5)):vPart<4.5?smoothstep(.55,.95,sin(vAt.y*30.+vAt.x*18.-time*9.+fb(p)*4.)*.5+.5):smoothstep(.8,1.,sin(vAt.y*5.+vAt.x*4.-time*3.2)*.5+.5);
      float a=clamp((rim*.7+n*.7+.22)*vLit,0.,1.25); if(a<.01) discard;
      vec3 c=mix(vBody*vBody*.75,vBody,clamp(n*1.1+rim*.7,0.,1.));c=mix(c,vLight,smoothstep(.75,1.25,n*.8+rim*.6*vLit)*.8);
      gl_FragColor=vec4(c*a,min(.92,a*.8));
    }` });

const EMIT = Object.freeze({ fire: ['forearm.R', 'hand.R', 'upper_arm.R'], frost: ['forearm.L', 'hand.L', 'upper_arm.L'], lightning: ['shin.L', 'foot.L', 'thigh.L'], gale: ['shin.R', 'foot.R', 'thigh.R'], steel: ['chest', 'spine', 'chest'] });
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
/** What burns on a knight: { set(pb, nowSec, dt) } for each frame he is drawn. parent: where its sparks live (the world). */
export class PieceGlow {
  constructor(instance, parent) {
    this.material = glowMaterial(); this.meshes = []; this.motes = new Motes(90); this.live = []; this.bones = {}; parent.add(this.motes.mesh); this.time = 0; this.due = 0;
    const found = []; instance.root.traverse((o) => { if (o.isBone) this.bones[o.name.replace('.', '')] ??= o; if (o.isSkinnedMesh && o.visible && !/^(HeroSword|Tabard|WhiteFlag|PalmRune|Visor|Crest|Cape)/i.test(o.name) && o.skeleton) found.push(o); });
    for (const mesh of found) {
      const geometry = partedGeometry(mesh); if (!geometry) continue;
      const glow = new THREE.SkinnedMesh(geometry, this.material); glow.name = 'PieceGlow'; glow.bindMode = mesh.bindMode; glow.bind(mesh.skeleton, mesh.bindMatrix); glow.position.copy(mesh.position); glow.quaternion.copy(mesh.quaternion); glow.scale.copy(mesh.scale);
      glow.frustumCulled = false; glow.renderOrder = 7; glow.castShadow = false; glow.receiveShadow = false; mesh.parent.add(glow); this.meshes.push(glow);
    }
    
  }
  /** levels: lights()' own. */
  set(levels, dt) {
    this.time += dt; this.material.uniforms.time.value = this.time; let sum = 0, r = 0, g = 0, b = 0;
    levels.forEach(({ level, flare }, i) => { this.material.uniforms.lit.value[i].set(level, flare); const k = level * 0.5 + flare * 1.4, c = this.material.uniforms.body.value[i]; sum += k; r += c.r * k; g += c.g * k; b += c.b * k; });
    for (const mesh of this.meshes) mesh.visible = sum > 0.01;
    this.light = { r, g, b, sum }; // (for his own stage: a lamp in the world would have every wall's shader built again)
    this.due += dt;
    while (this.due > 1 / 40) {
      this.due -= 1 / 40;
      levels.forEach(({ level, flare }, i) => { if (Math.random() > level * 0.42 + flare * 1.6) return; const element = ORDER[i], bone = this.bones[EMIT[element][Math.floor(Math.random() * (level > 0.6 ? 3 : 2))].replace('.', '')]; if (!bone || this.live.length > 85) return;
        bone.getWorldPosition(_v); const spread = element === 'steel' ? 0.24 : 0.11, up = { fire: 1.5, frost: -0.35, lightning: 0.3, gale: 0.9, steel: 0.7 }[element], out = { fire: 0.35, frost: 0.4, lightning: 2.2, gale: 1.6, steel: 1.2 }[element] * (1 + flare * 2);
        const dir = () => Math.random() * 2 - 1; this.live.push({ i, p: _v.clone().add(_w.set(dir(), dir(), dir()).multiplyScalar(spread)), v: new THREE.Vector3(dir() * out, up + dir() * out * 0.4, dir() * out), age: 0, ttl: (element === 'lightning' ? 0.18 : 0.5) * (0.7 + Math.random() * 0.6), size: element === 'frost' ? 0.018 : 0.013 }); });
    }
    this.motes.begin();
    this.live = this.live.filter((m) => { m.age += dt; if (m.age >= m.ttl) return false; m.p.addScaledVector(m.v, dt); const k = 1 - m.age / m.ttl, c = this.material.uniforms.body.value[m.i]; this.motes.put(m.p, _w.copy(m.v).multiplyScalar(0.035), m.size, k * 1.3, c.r, c.g, c.b); return true; });
    this.motes.end();
  }
  dispose() { for (const mesh of this.meshes) mesh.removeFromParent(); this.material.dispose(); this.motes.dispose(); }
}
/** What is alight on a knight now: in the scene as it comes up; and after it, one out for each blow he has given, and all of it as far as what is round him has run down. */
export function alight(pb, nowSec, limb = null) {
  const piece = pieceOf(pb); if (!piece) return null;
  const scene = pieceScene(pb, nowSec); if (scene && scene.since < scene.beats.blow) return lights(scene.beats, scene.since);
  const aura = pieceAura(piece, nowSec), have = ORDER.filter((element) => piece.tiers[element] > 0), out = have.length - pieceLeft(pb), fresh = Math.exp(-Math.max(0, nowSec - piece.auraAt) * 3.5);
  return ORDER.map((element) => { const n = have.indexOf(element); return n < 0 || n < out ? { level: 0, flare: 0 } : { level: (piece.tiers[element] >= 2 ? 1 : 0.5) * (0.25 + 0.75 * aura), flare: Math.max(0.7 * fresh, struck(limb, element, nowSec)) }; });
}

// (the limb he is throwing, brighter as it lands)
const struck = (limb, element, nowSec) => { const rule = limb && LIMBS.moves[limb.move]; if (rule?.element !== element) return 0; const age = nowSec - limb.at; return age < 0 ? 0 : 0.6 * clamp01(age / rule.startup) * Math.exp(-Math.max(0, age - rule.startup) * 6); };

// --- the backdrop -----------------------------------------------------------------------------------------------------
/** Only this is drawn while he is before it: himself, his backdrop and what lights him. */
export const STAGE_LAYER = 4;
const LOOKS = 7, STEPS = 5;
/** ...a knight put on it (he stays in the world too). */
export const onStage = (root) => root?.traverse?.((o) => o.layers.enable(STAGE_LAYER));
/** A dull cloth behind him, and the floor it comes down to. Each element has a part of it: his arms the corners over
 * them, his legs the corners under, and steel the middle. Drawn over the whole view, so its corners are the view's. */
export class PieceStage {
  constructor(scene) {
    this.material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, fog: false, toneMapped: false,
      uniforms: { level: { value: [0, 0, 0, 0, 0] }, flare: { value: [0, 0, 0, 0, 0] }, body: { value: COLOURS.map((c) => linear(c.body)) }, light: { value: COLOURS.map((c) => linear(c.light)) }, deep: { value: COLOURS.map((c) => linear(c.deep)) },
        time: { value: 0 }, aspect: { value: 1.78 }, back: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, feet: { value: new THREE.Vector4() }, middle: { value: new THREE.Vector2() }, home: { value: new THREE.Vector4() }, whirl: { value: new THREE.Vector2() }, burst: { value: new THREE.Vector2(-1, 0) }, steps: { value: Array.from({ length: STEPS }, () => new THREE.Vector4(0, 0, -1, 0)) }, boots: { value: [new THREE.Vector3(), new THREE.Vector3()] } },
      vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: `varying vec2 vP; uniform float level[5], flare[5], time, aspect; uniform vec3 body[5], light[5], deep[5], eye; uniform vec4 feet; uniform vec2 middle; uniform vec3 boots[2]; uniform vec4 home, steps[${STEPS}]; uniform vec2 whirl, burst; uniform mat4 back; ${NOISE}
        mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
        vec2 cells(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=vec2(h21(i+g),h21(i+g+19.7));float d=length(g+o-f);if(d<a){b=a;a=d;id=h21(i+g+4.1);}else b=min(b,d);}return vec2(b-a,id);}
        // what fills each part: how much of it is there (0..1) and its colour. q: from its own corner; d: how far (1: all of its part)
        vec4 fire(vec2 p,float d,float l){float n=fb(p*vec2(2.4,1.5)+vec2(sin(time*.5)*.2,-time*1.25))+.45*fb(p*vec2(6.,3.6)+vec2(3.,-time*2.3));float f=l*1.25-d+n*.95-.62;
          float cover_=smoothstep(.0,.07,f);if(burst.x>0.)f=mix(f,min(f,.12+.92*n),smoothstep(0.,.3,burst.x));vec3 c=mix(deep[0],body[0],smoothstep(.1,.32,f));c=mix(c,vec3(1.,.47,.07),smoothstep(.45,.75,f));c=mix(c,vec3(1.,.72,.26),smoothstep(.95,1.2,f+.35*(n-.7)));c*=.72+.5*smoothstep(.45,.95,n);return vec4(c,cover_);}
        vec4 frost(vec2 p,float d,float l){vec2 c=cells(p*3.1),e=cells(p*7.3+5.);float f=l*1.12-d-(c.y-.5)*.42;float edge=1.-smoothstep(.02,.07,c.x),fine=1.-smoothstep(.01,.05,e.x);
          float glint=pow(.5+.5*sin(time*1.6+c.y*40.),6.);vec3 k=mix(deep[1]*.75,body[1],.25+.6*c.y);k=mix(k,light[1],edge*.85+fine*.18+glint*.3);return vec4(k,smoothstep(.0,.03,f));}
        float jag(float x,float s){float i=floor(x),f=fract(x);return mix(h21(vec2(i,s)),h21(vec2(i+1.,s)),f)-.5;}
        vec4 storm(vec2 q,float d,float l){float r=length(q),a=atan(abs(q.y),abs(q.x));float f=l*1.15-d+(fb(q*2.2+vec2(time*.25,0.))-.5)*.5;vec3 c=mix(vec3(.10,.075,.05),deep[2]*.55,fb(q*2.6-vec2(time*.4,time*.1)));float b=0.;
          for(int i=0;i<5;i++){float s=float(i),at=.18+.3*s+.12*sin(time*.9+s*2.1);float w=jag(r*6.-time*.7+s*3.,s)*.42+jag(r*17.+time*1.3,s+9.)*.13;float g=abs(a-at-w*min(1.,r*1.6))*r;b+=.011/(g+.007)*(.45+.55*sin(time*2.4+s*1.7)*.5+.27);}
          c+=body[2]*min(b*.55,1.3)+light[2]*smoothstep(1.1,2.4,b)*.8;return vec4(c,smoothstep(.0,.1,f));}
        vec4 wind(vec2 q,float d,float l){float r=length(q),a=atan(q.y,q.x);float f=l*1.15-d;float s=sin(a*2.+r*9.-time*3.+fb(q*1.6)*2.6)*.5+.5,t=sin(a*3.+r*21.-time*4.6+fb(q*2.1+2.)*4.)*.5+.5;
          vec3 c=mix(deep[3]*.32,deep[3]*.9,smoothstep(.2,.8,s));c=mix(c,body[3],smoothstep(.72,.95,t)*.85);c=mix(c,light[3],smoothstep(.93,1.,t)*smoothstep(.4,.9,s)*.8);return vec4(c,smoothstep(-.02,.1,f+(s-.5)*.2));}
        vec4 plate(vec2 q,float l){float r=length(q),n=26.,a=atan(q.y,q.x)+time*.12,i=floor(a*n/6.2832),k=fract(a*n/6.2832);float R=.98*l*(mod(i,2.)<.5?1.:.78);float half_=min(k,1.-k)*6.2832/n*r;float f=min(half_-.006,(R-r)*.4-abs(k-.5)*6.2832/n*r);
          float bevel=smoothstep(0.,.5,k)*(1.-smoothstep(.5,1.,k)),sheen=pow(.5+.5*cos(a-time*1.5),14.);vec3 c=mix(deep[4]*.35,body[4]*.8,k<.5?.75:.2);c=mix(c,light[4],sheen*.55+(1.-smoothstep(.0,.008,abs(f)))*.55);c*=.45+.55*smoothstep(.1,.6,r);
          return vec4(c,smoothstep(0.,.005,f));}
        // the floor: the same four quarters under him as there are behind him (his own right and back, and so on), each lit as
        // its element is, and what is not lit taken by its neighbours; steel laid between them, and in a ring about his feet
        vec3 ground_(vec2 g,vec3 stone,float wave,out float lit_){
          float r=length(g),a=atan(g.y,g.x),wob=(fb(g*1.4+3.)-.5)*.5;vec2 dir=vec2(cos(a+wob*min(1.,r*.5)),sin(a+wob*min(1.,r*.5)));
          float best=-9.,next=-9.,l=0.;int own=-1;for(int i=0;i<4;i++){if(level[i]<.004)continue;vec2 way_=vec2(i==0||i==3?1.:-1.,i<2?1.:-1.)*.7071;float s=dot(dir,way_);if(s>best){next=best;best=s;own=i;l=level[i];}else next=max(next,s);}
          float steel=level[4],R=max(l*(.55+.75*max(0.,best)),wave)+(fb(g*3.)-.5)*.35;lit_=smoothstep(0.,.18,R-r);vec3 c=stone;
          if(own>=0){vec4 m=own==0?fire(g*.9,.25,.8):own==1?frost(g*.8,0.,1.):own==2?storm(g*.8,.1,1.):wind(g*.8,0.,1.);c=mix(stone,mix(stone*body[own]*2.2,m.rgb*.82,.8),lit_*m.a);}
          else if(steel>.004){lit_=steel*smoothstep(0.,.18,max(wave,.9)-r);c=mix(stone,deep[4]*(.35+.5*pow(.5+.5*cos(a*13.+time*.6),3.)),lit_*.85);}
          // (the steel in it: along the seams, and round him)
          float seam=own>=0&&next>-8.?smoothstep(.0,.05,.075/max(r,.35)-(best-next)):0.,ring_=1.-smoothstep(.022,.034,abs(r-.98));
          c=mix(c,mix(body[4],light[4],.35+.35*sin(r*7.-time*3.)),max(seam*smoothstep(.98,1.02,r),ring_)*steel*smoothstep(0.,.15,wave-r)*.85);return c;}
        void main(){
          vec2 p=vP*vec2(aspect,1.);vec4 far_=back*vec4(vP,1.,1.);vec3 way=normalize(far_.xyz/far_.w-eye);
          // the cloth: dull, a little brown, folded, and lit in the middle; it comes down and runs forward under him
          float folds=fb(vec2(p.x*2.2+fb(p*.8)*1.2,p.y*.35))*.5+fb(p*3.1)*.12;vec3 cloth=mix(vec3(.083,.074,.063),vec3(.205,.186,.158),folds+.25-.3*length(p-vec2(0.,.05)));
          vec3 c=cloth;
          float down=way.y<-1e-3?(feet.y-eye.y)/way.y:1e5;vec3 at=eye+way*down;float away=length(at.xz-feet.xz);float ground=(1.-smoothstep(3.1,6.4,length(at.xz-home.xz)))*step(down,5e4);
          vec3 boards=mix(vec3(.10,.088,.073),vec3(.21,.188,.155),fb(at.xz*1.7)*.8)*(1.-.35*smoothstep(.6,3.,away));
          vec3 cast_=vec3(0.);float all=0.;
          // (as he goes round, all of it goes round behind him; and when it goes off, the parts of it close over what cloth is left)
          float since=burst.x,wave=since<0.?0.:since*since*26.+since*2.5,close_=since<0.?0.:smoothstep(0.,.3,since),turn_=whirl.x+whirl.y*exp(-length(p-middle)*.8);
          vec2 b=turn_==0.?p:rot(turn_)*(p-middle)+middle;
          float w=max(.9,aspect*.94);
          // (closing over it, each keeps to the side of it that is nearest its own corner)
          float near_[4];for(int i=0;i<4;i++){vec2 corner=vec2(i==0||i==3?-aspect:aspect,i<2?1.:-1.);near_[i]=level[i]<.004?9.:length((b-corner)/vec2(w,1.02))/1.02;}float seam_=(vn(b*3.)-.5)*.16;
          for(int i=0;i<5;i++){float l=level[i];if(l<.004)continue;float k=1.+flare[i]*.9;vec4 m;
            if(i==4)m=plate((b-middle)/(1.+.22*burst.y*exp(-max(since,0.)*4.)),l);
            else{vec2 corner=vec2(i==0||i==3?-aspect:aspect,i<2?1.:-1.);vec2 q=b-corner;float d=near_[i];float n_=l*(1.02+.5*close_);m=i==0?fire(b,d,n_):i==1?frost(b,d,n_):i==2?storm(q*vec2(-1.,1.),d,n_):wind(q,d,n_);if(close_>0.){float o=9.;for(int j=0;j<4;j++)if(j!=i)o=min(o,near_[j]);m.a*=mix(1.,smoothstep(-.012,.012,o-d+seam_*(i==0||i==2?1.:-1.)),close_);}}
            float a=m.a*(i==4?.92:1.);c=mix(c,m.rgb*min(k,1.45)*.74,a);cast_+=body[i]*l*(.35+flare[i]*1.2);all+=l;}
          boards+=cast_*.30*exp(-away*.85);
          if(ground>.002){
            vec2 g=at.xz-home.xz;float hc=cos(home.w),hs=sin(home.w);g=vec2(g.x*hc-g.y*hs,g.x*hs+g.y*hc);if(turn_!=0.)g=rot(-whirl.x)*g;
            float lit_;boards=ground_(g,boards,wave,lit_);float fall=1.-.5*smoothstep(1.2,4.5,length(g));boards*=fall;
            // (each boot he comes down on rings out of it; the wave of it going off runs over it first)
            float r=length(g);if(since>=0.)boards+=mix(vec3(1.,.8,.5),vec3(1.),.4)*burst.y*.6*exp(-abs(r-wave)*2.6)*exp(-since*3.);
            for(int i=0;i<${STEPS};i++){float age=steps[i].z;if(age<0.||age>.5)continue;float o=length(at.xz-steps[i].xy);vec3 tint=steps[i].w<.5?body[2]:body[3];boards+=tint*all*.2*exp(-abs(o-age*3.4)*9.)*exp(-age*6.);}
          }
          c=mix(c,boards,ground*.96);
          // once, and over in half a second: a warm light out from him, and its edge going out across the cloth
          if(since>=0.&&burst.y>0.){float r=length(p-middle),glow=min(1.,since/.07)*exp(-since*5.);c+=vec3(1.,.83,.58)*burst.y*glow*(.5*exp(-r*1.5)+.32*exp(-abs(r-since*4.2)*5.));}
          float under=length((at.xz-feet.xz)*vec2(1.,1.))/feet.w;float dark_=.42*(1.-smoothstep(.2,1.,under));for(int i=0;i<2;i++)dark_=max(dark_,boots[i].z*(1.-smoothstep(.07,.27,length(at.xz-boots[i].xy))));c*=1.-dark_*step(down,5e4);
          c*=1.-.32*smoothstep(.9,2.1,length(p*vec2(.86,1.)));
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }` });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1000; this.mesh.visible = false; this.mesh.name = 'PieceStage'; this.mesh.layers.set(STAGE_LAYER);
    // (three lamps of its own: it is lit the same wherever in the world he began it)
    this.lamps = new THREE.Group(); this.lamps.visible = false;
    for (const [hex, power, at] of [[0xfff0dc, 1.5, [1.6, 3, -3]], [0xb9c6dc, 1.7, [-2.6, 2.2, 2.4]], [0xffd9ae, 1.3, [2.8, 1.8, 2.2]]]) { const lamp = new THREE.DirectionalLight(hex, power); lamp.position.set(...at); lamp.layers.set(STAGE_LAYER); lamp.target.layers.set(STAGE_LAYER); this.lamps.add(lamp, lamp.target); }
    this.heart = new THREE.PointLight(0xffffff, 0, 5, 1.6); this.heart.layers.set(STAGE_LAYER); this.heart.position.y = 1.1; this.lamps.add(this.heart);
    scene.add(this.mesh, this.lamps);
  }
  /** Before the camera draws: levels (lights()), where his feet and his chest are drawn, how high over the floor he is, which way he faces. */
  set(levels, camera, { feet, chest, boots = [], up = 0, yaw = 0, time, glow = null, home = feet, beats = null, calm = false }) {
    if (glow?.sum > 0) this.heart.color.setRGB(glow.r / glow.sum, glow.g / glow.sum, glow.b / glow.sum); this.heart.intensity = Math.min(9, (glow?.sum ?? 0) * 3.2) * (beats?.burst && time > beats.burst ? 0.6 : 1) * (beats ? 1 - smooth((time - beats.leap) / 0.12) : 1); // (he goes right through where it is)
    const u = this.material.uniforms; levels.forEach(({ level, flare }, i) => { u.level.value[i] = level; u.flare.value[i] = flare; });
    camera.updateMatrixWorld(); u.back.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); u.eye.value.copy(camera.position); u.aspect.value = camera.aspect; u.time.value = time;
    u.feet.value.set(feet.x, feet.y, feet.z, 0.75 + up * 0.7); _v.copy(chest).project(camera); u.middle.value.set(_v.x * camera.aspect * 0.5, 0.12 + _v.y * 0.3);
    u.home.value.set(home.x, home.y, home.z, yaw);
    if (beats) {
      const round = beats.spin === null ? 0 : clamp01((time - beats.spin) / (beats.burst - beats.spin)), some = beats.tense.length > 0;
      u.whirl.value.set(calm || !(round > 0 && round < 1) ? 0 : 2 * Math.PI * smooth(round), calm ? 0 : 1.5 * Math.sin(Math.PI * round) ** 2);
      u.burst.value.set(some && time >= (beats.burst ?? beats.back) ? time - (beats.burst ?? beats.back) : -1, beats.all ? (calm ? 0.5 : 1) : 0.4);
      const steps = footfalls(beats); u.steps.value.forEach((step, i) => { const one = steps[i]; if (one) step.set(home.x - Math.sin(yaw) * one.ahead, home.z - Math.cos(yaw) * one.ahead, time - one.at, one.side === 'L' ? 0 : 1); else step.z = -1; });
    }
    boots.forEach((boot, i) => { boot.getWorldPosition(_v); u.boots.value[i].set(_v.x, _v.z, 0.75 * clamp01(1 - Math.max(0, _v.y - feet.y - 0.13) * 3.5)); });
    this.lamps.position.set(feet.x, feet.y, feet.z); this.lamps.rotation.y = yaw; this.mesh.visible = this.lamps.visible = true;
  }
  get on() { return this.mesh.visible; }
  /** While he is before it, how much of the way is open to where he will be watched from after it: what is only drawn counts too (a tent's sign is nothing to walk into, and all there is to see from behind it). One look a few frames. */
  lookAhead(drawn, beats, since, feet, yaw) {
    if (this.ahead?.last > since || !this.ahead) this.ahead = { open: [], frames: 0 };
    this.ahead.last = since; if (!drawn || this.ahead.open.length >= LOOKS || this.ahead.frames++ % 5) return;
    const heart = _v.set(feet.x, feet.y + 1.25, feet.z), way = pieceCamera(beats, beats.cut + (this.ahead.open.length / (LOOKS - 1)) * (beats.free - beats.cut), feet, yaw).at.sub(heart), far = way.length(), meshes = [];
    drawn.traverseVisible((o) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isBatchedMesh && !o.material?.transparent && (o.geometry.index ?? o.geometry.attributes.position).count < 12000) meshes.push(o); });
    this.ray ??= new THREE.Raycaster(); this.ray.set(heart, way.normalize()); this.ray.far = far + 0.4;
    const hit = this.ray.intersectObjects(meshes, false)[0]; this.ahead.open.push(hit ? clamp01((hit.distance - 0.4) / far) : 1);
  }
  openAt(since, beats) {
    const open = this.ahead?.open; if (!open?.length) return 1;
    const at = clamp01((since - beats.cut) / (beats.free - beats.cut)) * (LOOKS - 1), i = Math.floor(at), least = (n) => Math.min(...[n - 1, n, n + 1].map((k) => open[Math.max(0, Math.min(open.length - 1, k))]));
    return THREE.MathUtils.lerp(least(i), least(i + 1), at - i);
  }
  /** Once, before it is wanted: what is drawn on it has its shaders built for its lamps, and the scene does not begin with a hitch. */
  warm(renderer, scene, camera, knight) {
    if (this.warmed === knight || !knight) return; this.warmed = knight; const seen = knight.visible, layers = camera.layers.mask;
    onStage(knight); knight.visible = this.mesh.visible = this.lamps.visible = true; camera.layers.set(STAGE_LAYER);
    try { renderer.compile(scene, camera); } finally { camera.layers.mask = layers; knight.visible = seen; this.hide(); }
  }
  hide() { this.mesh.visible = this.lamps.visible = false; }
  dispose() { this.mesh.removeFromParent(); this.lamps.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); }
}

/** The film's camera placed in the world: { at, look, fov } about his feet and the way he began it. */
export function pieceCamera(beats, since, feet, yaw, { calm = false } = {}) {
  const shot = cameraAt(beats, since, { calm }), c = Math.cos(yaw), s = Math.sin(yaw), placed = ([x, y, z]) => new THREE.Vector3(feet.x + x * c + z * s, feet.y + y, feet.z - x * s + z * c);
  return { at: placed(shot.at), look: placed(shot.look), fov: shot.fov, roll: shot.roll };
}

/** What is heard of everybody's, once each: hear(kind, player, { step, element, full, seconds }). */
export class PieceHeard {
  constructor() { this.of = new Map(); }
  update(players, clockOf, hear) {
    for (const p of players ?? []) {
      const now = clockOf(p.id), scene = pieceScene(p, now);
      if (!scene) { this.of.delete(p.id); continue; }
      const was = this.of.get(p.id), from = was?.born === p.ultimateState.piece.bornAt ? was.since : Math.max(-1, scene.since - 0.25), over = (at) => from < at && scene.since >= at; // (one come upon in the middle is taken up there)
      this.of.set(p.id, { born: p.ultimateState.piece.bornAt, since: scene.since });
      if (over(0.1)) hear('stance', p, {});
      scene.beats.tense.forEach((one, step) => { if (over(one.at + one.sec * DING)) hear('ding', p, { step, element: one.element, full: one.full }); });
      if (scene.beats.spin !== null && over(scene.beats.spin)) hear('spin', p, {});
      if (scene.beats.burst !== null && over(scene.beats.burst)) hear('burst', p, {});
      footfalls(scene.beats).forEach((one, step) => { if (over(one.at)) hear('step', p, { step }); });
      if (over(shatterAt(scene.beats))) hear('shatter', p, {});
      if (over(scene.beats.leap)) hear('leap', p, { seconds: scene.beats.cut - scene.beats.leap });
    }
  }
}
