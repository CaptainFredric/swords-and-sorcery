// The champion of Stabborn's own sword, and nobody else's: a spellblade as they were when there was more in them. It is
// the same thing as the one he is known by, a blade with an open book for its guard, and all of it is more so: the book is
// bound in purple and gold and stands wide open, its leaves up and lit from inside; what is written in it runs out of the
// spine and up the hollow of the blade to the point; the blade is broader, longer, horned over the guard, and gilt along
// its edges. It is never quite still: light comes up off it like heat, letters leave it, and now and then a leaf does.
//
// It hangs on the bone the ordinary sword has (looseSword.mjs), which is put out of sight, so it goes wherever that would.
// It is made out of that one: heated white in his hand, and this when it cools. Looks only: the reach is what it was.
import * as THREE from 'three';
import { LAID_OVER } from '../worlds/fireKit.mjs';
import { LOOSE_BONE } from './looseSword.mjs';

const clamp01 = (v) => Math.max(0, Math.min(1, v)), smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const GOLD = 0xe0a83c, PALE_GOLD = 0xffdc8a, STEEL = 0xf4f5ff, SHADE = 0xbcc2dc, PURPLE = 0x7a2be2, DEEP = 0x2b1050, IVORY = 0xfff0cc;
/** Metres along it from where it is held: the end of the pommel, the spine of the book, where the blade begins, its point. */
export const CHAMPION_SWORD = Object.freeze({ pommel: -0.27, spine: 0.14, from: 0.2, reach: 1.5 });
// the blade: metres along it, half its width, half its thickness at the middle
const BLADE = [[0.2, 0.05, 0.03], [0.31, 0.052, 0.032], [0.37, 0.062, 0.034], [0.62, 0.058, 0.033], [0.92, 0.066, 0.032], [1.12, 0.076, 0.03], [1.26, 0.066, 0.026], [1.5, 0, 0]];
const HOLLOW = 0.4; // (how much of its width the hollow down its middle takes)

/** Flat faces, each its own colour. */
class Faces {
  constructor() { this.position = []; this.color = []; this.tone = new THREE.Color(); }
  put(points, hex, shade = 1) {
    this.tone.setHex(hex).multiplyScalar(shade);
    for (let i = 1; i + 1 < points.length; i += 1) for (const p of [points[0], points[i], points[i + 1]]) { this.position.push(...p); this.color.push(this.tone.r, this.tone.g, this.tone.b); }
  }
  /** Rings of points joined up, one to the next, and closed at both ends. */
  tube(rings, hex) {
    const tone = typeof hex === 'function' ? hex : () => hex;
    for (let i = 0; i + 1 < rings.length; i += 1) { const a = rings[i], b = rings[i + 1]; for (let k = 0; k < a.length; k += 1) { const n = (k + 1) % a.length; this.put([a[k], a[n], b[n], b[k]], tone(i, k)); } }
    this.put([...rings[0]].reverse(), tone(0, 0)); this.put(rings.at(-1), tone(rings.length - 2, 0));
  }
  /** A box between two ends, each { at, x, y } (half its sides, as vectors). */
  bar(a, b, hex) { const ring = ({ at, x, y }) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, t]) => at.map((v, i) => v + x[i] * s + y[i] * t)); this.tube([ring(a), ring(b)], hex); }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3)); g.computeVertexNormals(); return g;
  }
}
const round = (y, r, n = 8, squash = 1) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2; return [Math.cos(a) * r, y, -Math.sin(a) * r * squash]; });
// the covers of the book: out from the spine to either side, and leaning up toward the point like wings half raised
const COVER = Object.freeze({ long: 0.3, lean: 0.36, deep: 0.115 });
const cover = (side, along, up, z) => { const c = Math.cos(COVER.lean), s = Math.sin(COVER.lean); return [side * (along * c - up * s), CHAMPION_SWORD.spine + along * s + up * c, z]; };

function solidParts() {
  const f = new Faces();
  // --- the blade: a hollow down each face, a bevel to either side of it, and a gilt edge
  for (let i = 0; i + 1 < BLADE.length; i += 1) {
    const [y0, w0, t0] = BLADE[i], [y1, w1, t1] = BLADE[i + 1];
    for (const z of [1, -1]) for (const x of [1, -1]) {
      const face = (from, to, hex, shade) => { const at = ([share, deep], y, w, t) => [x * w * share, y, z * t * deep], quad = [at(from, y0, w0, t0), at(to, y0, w0, t0), at(to, y1, w1, t1), at(from, y1, w1, t1)]; f.put(x * z > 0 ? quad : quad.reverse(), hex, shade); };
      face([0, 0.35], [HOLLOW * 0.8, 0.35], DEEP); face([HOLLOW * 0.8, 0.35], [HOLLOW, 1], GOLD); face([HOLLOW, 1], [0.84, 0.42], x > 0 ? STEEL : SHADE); face([0.84, 0.42], [1, 0], PALE_GOLD);
    }
  }
  for (const x of [1, -1]) {
    // horns, over the guard, swept toward the point
    const horn = [[0.03, 0.335, 0.045, 0.02], [0.082, 0.365, 0.034, 0.018], [0.118, 0.42, 0.02, 0.012], [0.128, 0.485, 0.002, 0.002]].map(([out, y, half, deep]) => [[x * out, y + half * 0.6, 0], [x * (out + half * 0.2), y, deep], [x * out, y - half * 0.6, 0], [x * (out + half * 0.2), y, -deep]]);
    f.tube(x > 0 ? horn : horn.map((ring) => [...ring].reverse()), GOLD);
    // --- the book: its boards, gold at the corners and along the outer edge, and the thick of its leaves on them
    const board = (from, to, low, high, deep, hex) => { const corner = [[from, low], [to, low], [to, high], [from, high]].map(([a, u]) => [cover(x, a, u, deep), cover(x, a, u, -deep)]), ring = (k) => corner.map((c) => c[k]); const rings = [ring(0), ring(1)]; f.tube(x > 0 ? rings : rings.map((r) => [...r].reverse()), hex); };
    board(0.03, COVER.long, -0.016, 0.004, COVER.deep, PURPLE); board(COVER.long - 0.012, COVER.long + 0.012, -0.022, 0.01, COVER.deep + 0.006, GOLD);
    for (const z of [1, -1]) { const at = (a, u, w) => cover(x, a, u, z * w); f.bar({ at: at(COVER.long - 0.075, -0.006, COVER.deep - 0.02), x: [0.03, 0.012, 0], y: [0, 0, 0.028] }, { at: at(COVER.long + 0.004, -0.006, COVER.deep - 0.02), x: [0, 0.02, 0], y: [0, 0, 0.03] }, GOLD); }
    board(0.03, COVER.long - 0.03, 0.004, 0.036, COVER.deep - 0.014, 0xe9d3a0);
    // what is on the outside of them: a gold border, and his sign, a sword set in a diamond, raised off the board
    const raised = (points, up = -0.024, deep = 0.006) => { const low = points.map(([a, w]) => cover(x, a, -0.016, w)), high = points.map(([a, w]) => cover(x, a, up, w)); f.tube(x > 0 ? [low, high] : [low.reverse(), high.reverse()], deep ? GOLD : 0xb277ff); };
    const strap = ([a, w], [b, v], half) => { const l = Math.hypot(b - a, v - w) || 1, p = -(v - w) / l * half, q = (b - a) / l * half; raised([[a + p, w + q], [b + p, v + q], [b - p, v - q], [a - p, w - q]]); };
    const W = COVER.deep - 0.012, A0 = 0.062, A1 = COVER.long - 0.03, mid = (A0 + A1) / 2; strap([A0, W], [A1, W], 0.006); strap([A0, -W], [A1, -W], 0.006); strap([A0, -W], [A0, W], 0.006); strap([A1, -W], [A1, W], 0.006);
    const D = [[mid - 0.075, 0], [mid, 0.066], [mid + 0.075, 0], [mid, -0.066]]; for (let k = 0; k < 4; k += 1) strap(D[k], D[(k + 1) % 4], 0.005); strap([A0, 0], [A1, 0], 0.0055); strap([mid - 0.03, -0.034], [mid - 0.03, 0.034], 0.005);
    raised([[mid - 0.022, 0], [mid, 0.018], [mid + 0.022, 0], [mid, -0.018]], -0.036, 0);
    // a finial past each cover, turned up
    const tip = [[COVER.long + 0.008, 0, 0.026], [COVER.long + 0.045, 0.012, 0.018], [COVER.long + 0.075, 0.05, 0.002]].map(([a, u, r]) => [[a, u + r, 0], [a, u, r], [a, u - r, 0], [a, u, -r]].map(([p, q, z]) => cover(x, p, q, z)));
    f.tube(x > 0 ? tip : tip.map((ring) => [...ring].reverse()), GOLD);
  }
  // the spine, clasped, with a stone in it on either face
  f.tube([round(0.085, 0.036), round(0.105, 0.05, 8, 1.15), round(0.19, 0.055, 8, 1.1), round(0.225, 0.04, 8, 0.9)], GOLD);
  for (const z of [1, -1]) { const y = 0.15, ring = [[0, 0.036], [0.026, 0], [0, -0.036], [-0.026, 0]].map(([a, b]) => [a, y + b, z * 0.056]), peak = [0, y, z * 0.082]; for (let k = 0; k < 4; k += 1) { const face = [ring[k], ring[(k + 1) % 4], peak]; f.put(z > 0 ? face.reverse() : face, 0x9a4dff, 0.8 + 0.2 * k); } }
  // --- the grip, wound, and the pommel: a crown of gold round a stone
  f.tube([round(-0.2, 0.025), round(0.09, 0.028)], 0x2c1440); for (const y of [-0.17, -0.1, 0.03, 0.07]) f.tube([round(y - 0.006, 0.0305), round(y + 0.006, 0.0305)], GOLD);
  f.tube([round(-0.205, 0.028), round(-0.215, 0.046), round(-0.24, 0.05)], GOLD); f.tube([round(-0.275, 0.012, 6), round(-0.258, 0.034, 6), round(-0.236, 0.036, 6)].map((r) => r), 0x9a4dff);
  return f.geometry();
}

const NOISE = `float h11(float n){return fract(sin(n*127.1)*43758.5453);} float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
  // a letter of his: three strokes between the nine places of its square, and a stem (p from 0 to 1, id which letter)
  float stroke(vec2 p,vec2 a,vec2 b){vec2 d=b-a,q=p-a;return length(q-d*clamp(dot(q,d)/max(dot(d,d),1e-4),0.,1.));}
  vec2 place(float n){return vec2(.2+.3*mod(floor(n),3.),.14+.36*floor(mod(n,9.)/3.));}
  float letter(vec2 p,float id){float d=stroke(p,vec2(.5,.12),vec2(.5,.88)); vec2 a=place(h11(id)*9.); for(int i=1;i<4;i++){vec2 b=place(h11(id+float(i)*7.3)*9.); d=min(d,stroke(p,a,b)); a=b;} return d;}`;
// what is written, running up the hollow. (`along`: metres up the blade; `over`: -1 to 1 across the hollow)
const writing = () => new THREE.ShaderMaterial({ ...LAID_OVER, side: THREE.DoubleSide, uniforms: { time: { value: 0 }, level: { value: 0 }, blaze: { value: 0 } },
  vertexShader: 'attribute vec2 lies; varying vec2 vLies; void main(){ vLies=lies; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform float time, level, blaze; varying vec2 vLies; ${NOISE}
    void main(){
      float run=vLies.y*17.-time*1.15, id=floor(run); vec2 p=vec2(vLies.x*.62+.5,fract(run)*1.12-.06);
      float d=letter(p,id), ink=1.-smoothstep(.055,.10,d), round_=exp(-d*7.), side=1.-vLies.x*vLies.x;
      // (a pulse goes up it, now and then, faster than the words do)
      float beat=pow(max(0.,1.-abs(fract(vLies.y*.42-time*.55)-.5)*5.),2.), under=(.4+.5*vn(vec2(vLies.x*2.,vLies.y*9.-time*2.4)))*side;
      vec3 c=vec3(.30,.05,.85)*under*(.75+.9*beat+blaze)+vec3(.62,.22,1.)*round_*.55*side+vec3(1.,.74,.32)*ink*(.9+.5*beat+blaze);
      gl_FragColor=vec4(c*level,level*(.35+.5*ink));
      #include <colorspace_fragment>
    }` });
// the light standing off it: round the blade, never over it, drawn up toward the point and torn as it goes
const mantle = () => new THREE.ShaderMaterial({ ...LAID_OVER, side: THREE.DoubleSide, uniforms: { time: { value: 0 }, level: { value: 0 }, blaze: { value: 0 }, behind: { value: 0.05 } },
  vertexShader: `attribute vec3 lies; uniform float time, blaze, behind; varying vec3 vLies; varying vec2 vWild; ${NOISE}
    void main(){
      // (a strip that faces whoever looks, down the middle of it: lies.x across, -1 to 1; lies.y metres up it; lies.z half the width of the steel there)
      vec4 a=modelViewMatrix*vec4(0.,lies.y,0.,1.), b=modelViewMatrix*vec4(0.,lies.y+.05,0.,1.); vec2 up=b.xy/-b.z-a.xy/-a.z; float seen=length(up); up=seen>1e-5?up/seen:vec2(0.,1.);
      vec4 w=modelViewMatrix*vec4(lies.z,lies.y,0.,1.)-a; float steel=max(.022,length(w.xy));
      float wide=steel+(.10+.06*blaze)*(1.-.45*smoothstep(1.2,1.66,lies.y)); a.xy+=vec2(up.y,-up.x)*lies.x*wide; vLies=vec3(lies.x*wide,lies.y,steel); vWild=vec2(wide,0.);
      gl_Position=projectionMatrix*a; vec4 back=projectionMatrix*vec4(a.xy,a.z-behind,1.); gl_Position.z=back.z/back.w*gl_Position.w;
    }`,
  fragmentShader: `uniform float time, level, blaze; varying vec3 vLies; varying vec2 vWild; ${NOISE}
    void main(){
      float off=abs(vLies.x)-vLies.z*.8, reach=max(.01,vWild.x-vLies.z*.8), k=clamp(off/reach,0.,1.), side=sign(vLies.x);
      float up=vLies.y*7.-time*2.9, tongue=vn(vec2(k*1.6+side*9.,up-k*1.4))*.62+vn(vec2(k*3.4-side*4.,up*2.6-time*1.9-k*2.))*.38;
      float ends=smoothstep(.16,.34,vLies.y)*(1.-smoothstep(1.42,1.64,vLies.y));
      float torn=tongue*(1.25+.3*blaze)-.12, flame=smoothstep(k,k+.16,torn)*(1.-.75*k)*ends, soft=pow(1.-k,3.)*ends*.16, a=clamp(flame*.62+soft,0.,1.)*level;
      if(a<.006) discard;
      vec3 c=mix(vec3(1.,.52,.10),vec3(.30,.05,.86),smoothstep(.05,.5,k+.25*(1.-smoothstep(0.,.3,torn-k)))); c=mix(c,vec3(1.,.86,.55),(.35+.4*blaze)*pow(1.-k,4.));
      gl_FragColor=vec4(c*a,a*.4);
      #include <colorspace_fragment>
    }` });
// the leaves of the book: lit from inside, never still, lines of writing on them
const leaves = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: { value: 0 }, level: { value: 1 }, blaze: { value: 0 } },
  vertexShader: `attribute vec3 leaf; attribute vec2 page; uniform float time, blaze; varying vec2 vPage; varying float vLeaf;
    // (leaf: which side; how far up it stands, radians; its own time)
    void main(){
      vPage=page; vLeaf=leaf.z; float stir=(.05+.10*blaze)*sin(time*(2.1+leaf.z)+leaf.z*9.)*page.x+.05*sin(time*5.3+leaf.z*17.+page.x*4.)*page.x*page.x;
      float a=leaf.y+stir-.55*page.x*page.x*(leaf.y-.5), l=page.x*(.205+.03*sin(leaf.z*31.)); vec3 at=vec3(leaf.x*(.018+cos(a)*l),.168+sin(a)*l,position.z*(1.-.1*page.x));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
    }`,
  fragmentShader: `uniform float time, level, blaze; varying vec2 vPage; varying float vLeaf; ${NOISE}
    void main(){
      float line=fract(vPage.x*11.), row=floor(vPage.x*11.), word=step(.28,h21(vec2(floor(vPage.y*11.),row+vLeaf*50.))), ink=step(.35,line)*step(line,.6)*word*step(.12,vPage.y)*step(vPage.y,.88)*step(.1,vPage.x)*step(vPage.x,.93);
      float edge=smoothstep(.86,1.,max(vPage.x,abs(vPage.y*2.-1.))), lit=.62+.38*(1.-vPage.x)+.25*blaze; vec3 c=mix(vec3(1.,.86,.58),vec3(1.,.96,.86),1.-vPage.x)*lit*(.86+.14*fract(vLeaf*3.7)); c=mix(c,vec3(.42,.10,.80),ink*.8); c=mix(c,vec3(1.,.66,.16),edge*.7);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }` });
// what has left it: letters going up out of the blade, and leaves out of the book, each gone in a moment
const loose = () => new THREE.ShaderMaterial({ ...LAID_OVER, side: THREE.DoubleSide, uniforms: {},
  vertexShader: `attribute vec3 iAt; attribute vec4 iForm; varying vec2 vUv; varying vec2 vKind;
    // (iForm: half its size; how much of it is left, 0..1; how far it has turned; which it is: under 0 a leaf, else a letter)
    void main(){
      vUv=uv; vKind=vec2(iForm.y,iForm.w); vec4 at=modelViewMatrix*vec4(iAt,1.); vec2 p=(uv*2.-1.)*iForm.x; float c=cos(iForm.z), s=sin(iForm.z);
      if(iForm.w<0.){ p*=vec2(1.,1.35); p.x*=cos(iForm.z*2.3); p.y+=.18*iForm.x*sin(uv.x*3.14); } else { c=cos(iForm.z*.25); s=sin(iForm.z*.25); }
      at.xy+=vec2(p.x*c-p.y*s,p.x*s+p.y*c); gl_Position=projectionMatrix*at;
    }`,
  fragmentShader: `varying vec2 vUv; varying vec2 vKind; ${NOISE}
    void main(){
      float left=vKind.x; vec3 c; float a;
      if(vKind.y<0.){ float burn=vn(vUv*5.+vKind.y*13.)*.75+vUv.y*.25, there=smoothstep(burn-.02,burn+.05,left*1.25), rim=there*(1.-smoothstep(burn+.05,burn+.22,left*1.25)); if(there<.02) discard; float line=step(.4,fract(vUv.y*11.))*step(.12,vUv.x)*step(vUv.x,.88)*step(.08,vUv.y)*step(vUv.y,.92)*step(.3,h21(vec2(floor(vUv.x*9.),floor(vUv.y*11.)))); c=mix(mix(vec3(1.,.9,.66)*.82,vec3(.42,.12,.8),line*.7),vec3(1.,.55,.12)*1.3,rim); a=there*.95; }
      else { float d=letter(vUv,vKind.y), ink=1.-smoothstep(.05,.11,d), glow=max(0.,exp(-d*9.)-.22)*.35*smoothstep(.5,.36,length(vUv-.5)); a=(ink+glow)*left; if(a<.01) discard; c=mix(vec3(.66,.26,1.),vec3(1.,.86,.5),ink); }
      gl_FragColor=vec4(c*a,a*(vKind.y<0.?1.:.25));
      #include <colorspace_fragment>
    }` });

let shared = null;
/** The shapes of it, made once for every champion there is. In its own frame: +y to the point, x across its width, z through it. */
export function championShapes() {
  if (shared) return shared;
  const strip = { position: [], lies: [] }, hull = { position: [], lies: [], index: [] }, book = { position: [], leaf: [], page: [], index: [] };
  for (let i = 0; i + 1 < BLADE.length; i += 1) for (const z of [1, -1]) {
    const [y0, w0, t0] = BLADE[i], [y1, w1, t1] = BLADE[i + 1], a = HOLLOW * 0.8, off = 0.0015, at = (x, y, w, t) => [[x * w * a, y, z * (t * 0.35 + off)], [x, y]];
    for (const [p, l] of [at(-1, y0, w0, t0), at(1, y0, w0, t0), at(1, y1, w1, t1), at(-1, y0, w0, t0), at(1, y1, w1, t1), at(-1, y1, w1, t1)]) { strip.position.push(...p); strip.lies.push(l[0] * z, l[1]); }
  }
  const wideAt = (y) => { const i = Math.max(0, BLADE.findIndex(([at]) => at >= y) - 1), a = BLADE[i], b = BLADE[i + 1]; return y >= 1.5 ? 0 : a[1] + (b[1] - a[1]) * clamp01((y - a[0]) / (b[0] - a[0])); };
  const rows = 30; for (let i = 0; i <= rows; i += 1) for (const x of [-1, -0.5, 0, 0.5, 1]) { const y = 0.16 + (1.68 - 0.16) * i / rows; hull.position.push(0, y, 0); hull.lies.push(x, y, wideAt(Math.min(1.5, y))); }
  for (let i = 0; i < rows; i += 1) for (let k = 0; k < 4; k += 1) { const a = i * 5 + k; hull.index.push(a, a + 1, a + 6, a, a + 6, a + 5); }
  for (const side of [1, -1]) for (const [n, stands] of [0.5, 0.68, 0.88, 1.1, 1.32].entries()) {
    const own = n * 0.61 + (side > 0 ? 0 : 0.33), base = book.position.length / 3;
    for (let i = 0; i <= 5; i += 1) for (const v of [0, 1]) { book.position.push(0, 0.15, (v * 2 - 1) * (COVER.deep - 0.018)); book.leaf.push(side, stands, own); book.page.push(i / 5, v); }
    for (let i = 0; i < 5; i += 1) { const a = base + i * 2; book.index.push(a, a + 2, a + 3, a, a + 3, a + 1); }
  }
  const made = (fields, index = null) => { const g = new THREE.BufferGeometry(); for (const [name, [list, size]] of Object.entries(fields)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size)); if (index) g.setIndex(index); return g; };
  return (shared = { solid: solidParts(), strip: made({ position: [strip.position, 3], lies: [strip.lies, 2] }), hull: made({ position: [hull.position, 3], lies: [hull.lies, 3] }, hull.index), book: made({ position: [book.position, 3], leaf: [book.leaf, 3], page: [book.page, 2] }, book.index) });
}

const LOOSE = 30, _p = new THREE.Vector3(), _q = new THREE.Vector3(), _m = new THREE.Matrix4();
/** The sword on its own, wherever it is wanted. set({ level, blaze, heat }, seconds): how much light is in it; how hard it burns; how white it is with being made. */
export class ChampionSword {
  /** parent: where what has left it is (the world, or what hangs in front of my own eyes). behind: how far behind the steel its light is. */
  constructor(parent = null, { behind = 0.05, shed = 1, wide = 1, bright = 1 } = {}) {
    const shapes = championShapes(); this.group = new THREE.Group(); this.group.name = 'ChampionSword'; this.time = Math.random() * 50; this.due = 0; this.live = []; this.shed = shed; this.bright = bright; this.next = 0; this.group.scale.set(wide, 1, wide); this.size = this.group.scale.clone();
    this.steel = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.34, metalness: 0.25, emissive: 0xffe9b8, emissiveIntensity: 0 });
    // (it is the blade that is heated: the book would not thank him)
    this.steel.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUpIt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUpIt=position.y;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUpIt;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=mix(.1,1.,smoothstep(.24,.46,vUpIt));');
    }; this.steel.customProgramCacheKey = () => 'champion-steel';
    this.solid = new THREE.Mesh(shapes.solid, this.steel); this.solid.castShadow = true; this.solid.name = 'ChampionSteel';
    this.words = new THREE.Mesh(shapes.strip, writing()); this.words.renderOrder = 5; this.light = new THREE.Mesh(shapes.hull, mantle()); this.light.renderOrder = 6; this.light.material.uniforms.behind.value = behind; this.book = new THREE.Mesh(shapes.book, leaves());
    for (const mesh of [this.solid, this.words, this.light, this.book]) { mesh.frustumCulled = false; this.group.add(mesh); }
    const quad = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.setIndex(quad.index); g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    g.setAttribute('iAt', this.at = new THREE.InstancedBufferAttribute(new Float32Array(LOOSE * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iForm', this.form = new THREE.InstancedBufferAttribute(new Float32Array(LOOSE * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
    this.loose = new THREE.Mesh(g, loose()); this.loose.name = 'ChampionLoose'; this.loose.frustumCulled = false; this.loose.renderOrder = 8; parent?.add(this.loose);
  }
  get meshes() { return [this.solid, this.words, this.light, this.book, this.loose]; }
  set({ level = 1, blaze = 0, heat = 0 } = {}, dt = 0) {
    this.time += dt; const beat = 0.92 + 0.08 * Math.sin(this.time * 2.6);
    this.steel.emissiveIntensity = 0.1 * level + heat * 1.6 + 0.12 * blaze;
    for (const mesh of [this.words, this.light, this.book]) { const u = mesh.material.uniforms; u.time.value = this.time; u.level.value = level * this.bright * (mesh === this.light ? beat : 1); u.blaze.value = blaze + heat * 0.6; }
    this.#leave(dt, level * this.shed, blaze);
  }
  // letters off the blade, all along it; and a leaf now and then
  #leave(dt, level, blaze) {
    const parent = this.loose.parent; if (!parent) return;
    this.due += dt * (10 + 34 * blaze) * level;
    if (this.due > 1) { this.group.updateWorldMatrix(true, false); _m.copy(parent.matrixWorld).invert().multiply(this.group.matrixWorld); }
    while (this.due > 1) {
      this.due -= 1; if (this.live.length >= LOOSE) continue; this.next += 1; const leaf = this.next % 9 === 4, dir = () => Math.random() * 2 - 1;
      const at = leaf ? new THREE.Vector3(dir() * 0.12, 0.3, dir() * 0.06) : new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * (0.03 + Math.random() * 0.05), 0.3 + Math.random() * 1.15, dir() * 0.03);
      this.live.push({ p: at.applyMatrix4(_m), v: new THREE.Vector3(dir() * 0.16, 0.34 + Math.random() * 0.3, dir() * 0.16), age: 0, ttl: leaf ? 1.3 : 0.7 + Math.random() * 0.5, size: leaf ? 0.05 : 0.017 + Math.random() * 0.012, turn: dir() * 0.8, spin: dir() * (leaf ? 3.4 : 1.4), kind: leaf ? -1 - Math.random() * 8 : 1 + Math.floor(Math.random() * 200) });
    }
    this.live = this.live.filter((one) => (one.age += dt) < one.ttl); let i = 0;
    for (const one of this.live) {
      one.p.addScaledVector(one.v, dt); one.v.multiplyScalar(1 - 0.6 * dt); one.turn += one.spin * dt; const k = one.age / one.ttl;
      this.at.setXYZ(i, one.p.x + (one.kind < 0 ? 0.05 * Math.sin(one.age * 5 + one.kind) : 0), one.p.y, one.p.z); this.form.setXYZW(i, one.size, one.kind < 0 ? 1 - smooth((k - 0.3) / 0.7) : Math.min(1, k * 7) * (1 - k), one.turn, one.kind); i += 1;
    }
    this.loose.geometry.instanceCount = i; this.at.needsUpdate = this.form.needsUpdate = true;
  }
  dispose() { this.group.removeFromParent(); this.loose.removeFromParent(); this.loose.geometry.dispose(); for (const mesh of this.meshes) mesh.material.dispose(); }
}

// Sweep a seam along the back of the turning blade. Both skins evaluate
// the same world-space point against this viewer's eye and the grip axis.
// A point changes on its first passage behind the axis after its length
// band enters the pass. The last full turn finishes even the tip.
function rollingBlade(bone, sword, own, axis) {
  const angle = { value: 0 }, inverse = { value: new THREE.Matrix4() };
  const modify = (material, enhanced) => {
    const compile = material.onBeforeCompile;
    material.onBeforeCompile = function(shader, renderer) {
      compile.call(this, shader, renderer);
      Object.assign(shader.uniforms, { rollAngle: angle, bladeFrame: inverse });
      shader.vertexShader = 'varying vec3 bladeWorld;\n' + shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nbladeWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader = 'varying vec3 bladeWorld; uniform mat4 bladeFrame; uniform float rollAngle;\n' +
        shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
          #include <clipping_planes_fragment>
          if (rollAngle > 0.) {
            vec3 p=(bladeFrame*vec4(bladeWorld,1.)).xyz;
            vec2 eye=(bladeFrame*vec4(cameraPosition,1.)).xz;
            float around=atan(p.x*eye.y-p.z*eye.x,dot(p.xz,eye)+.000001);
            float passed=mod(around+3.141593,6.283185);
            float start=clamp((p.y+.27)/1.77,0.,1.)*3.141593;
            if ((rollAngle-start >= passed) == ${enhanced ? 'false' : 'true'}) discard;
          }`);
    };
    material.customProgramCacheKey = () => enhanced ? 'paragone-roll' : 'plain-roll';
    material.needsUpdate = true;
    return material;
  };
  modify(sword.steel, true);
  const skins = own.map(([mesh, mask]) => {
    const original = mesh.material;
    const clone = m => modify(m.clone(), false);
    return { mesh, mask, original, rolling: Array.isArray(original) ? original.map(clone) : clone(original) };
  });
  return {
    update(radians) {
      const rolling = radians > 0 && radians < 3*Math.PI;
      if (rolling || angle.value) {
        for (const { mesh, mask, original, rolling: skin } of skins) {
          mesh.material = rolling ? skin : original;
          mesh.layers.mask = rolling ? mask : 0;
        }
      }
      angle.value = rolling ? radians : 0;
      if (radians) {
        // SwordHold restores the grip before each frame.
        bone.rotateOnAxis(axis, radians);
        sword.group.updateWorldMatrix(true, false);
        inverse.value.copy(sword.group.matrixWorld).invert();
      }
      for (const mesh of [sword.words, sword.book, sword.light]) mesh.visible = !rolling || radians > 2.85*Math.PI;
    },
    dispose() {
      for (const { mesh, original, rolling } of skins) {
        mesh.material = original;
        for (const m of [rolling].flat()) m.dispose();
      }
    },
  };
}

/** That sword in a knight's hand in place of their own. Null for a model with no sword to put it in place of. */
export function hangChampionSword(root, parent, options = {}) {
  const bone = root?.getObjectByName?.(LOOSE_BONE), shape = bone?.userData.sword, own = []; if (!shape) return null;
  root.traverse((o) => { if (o.isMesh && /^HeroSword/i.test(o.name)) own.push([o, o.layers.mask]); }); if (!own.length) return null;
  const sword = new ChampionSword(parent, options), aim = _p.fromArray(shape.aim).normalize(), wide = _q.fromArray(shape.wide).addScaledVector(aim, -_q.dot(aim)).normalize();
  sword.group.quaternion.setFromRotationMatrix(_m.makeBasis(wide, aim, new THREE.Vector3().crossVectors(wide, aim)));
  // (where the other really lies: along the line through its point, which need not go through the middle of the hand's hold; and by its pommel)
  const point = new THREE.Vector3(), v = new THREE.Vector3(); let most = -Infinity, least = Infinity, ends = 0;
  for (const [mesh] of own) { const { position } = mesh.geometry.attributes, inverse = mesh.skeleton?.boneInverses[mesh.skeleton.bones.indexOf(bone)]; if (!inverse) continue;
    for (let i = 0; i < position.count; i += 1) { v.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse); const at = v.dot(aim); least = Math.min(least, at); if (at > most + 0.01) { point.set(0, 0, 0); ends = 0; } most = Math.max(most, at); if (at > most - 0.01) { point.add(v); ends += 1; } } }
  if (ends) { point.divideScalar(ends); sword.group.position.copy(point).addScaledVector(aim, least - CHAMPION_SWORD.pommel - point.dot(aim)); }
  bone.add(sword.group);
  const roll = rollingBlade(bone, sword, own, aim.clone());
  for (const mesh of sword.meshes) mesh.layers.mask = own[0][1];
  let held = false, warming = false; sword.group.visible = sword.loose.visible = false;
  return {
    sword, get held() { return held; },
    /** Which of the two he has. */
    take(on) {
      if (on === held) return;
      held = on;
      sword.group.visible = sword.loose.visible = on;
      if (!on) { roll.update(0); sword.live.length = 0; }
      for (const [mesh, mask] of own) mesh.layers.mask = on ? 0 : mask;
    },
    /** Each frame. (Whoever puts his own sword out of sight for a while puts this out of sight) */
    set(state, dt) {
      if (!held) return; for (const [mesh] of own) mesh.layers.mask = 0; // (the arms in view are put on their own layer anew each frame)
      if (warming) this.warm(false); sword.group.visible = own[0][0].visible; sword.group.scale.y = 1 + 0.5 * (state.drawn ?? 0); roll.update(state.roll ?? 0); sword.set(state, dt);
    },
    /** Drawn, too small to see, before it is wanted: the first of anything drawn takes a moment. */
    warm(on) { if (on === warming || (on && held)) return; warming = on; sword.group.scale.copy(sword.size).multiplyScalar(on ? 1e-4 : 1); sword.group.visible = sword.loose.visible = on || held; if (on) sword.set({ level: 0.01 }, 0); },
    dispose() { roll.dispose(); this.take(false); sword.dispose(); },
  };
}
