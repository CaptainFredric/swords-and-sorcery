// A knight lacking integrity (Sunder All That Rusts: shared/src/rust.mjs), seen on them: cracks run through the plate and
// the blade and rust creeps out of them; pieces break clean out of the plate, and what he wears under it shows through;
// and first the crest, then one shoulder, then the other come off him whole and lie where they fall. Drawn in the
// knight's own materials, in the plate's own resting place, so a break stays where it opened however they move. Nothing
// of the model is changed, and nothing is worked out for a knight who is whole.
import * as THREE from 'three';

/** For a material's shader: needs `vec3 vSteelPos` (the resting place) and `uniform float uRust` (0 whole .. 1). */
export const RUST_GLSL = `
  vec3 rustHash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
  // (x: how near the edge between two shards; y: which shard; z: which is the next one over)
  vec3 rustShards(vec3 p){
    vec3 cell=floor(p), f=fract(p); float near=9., next=9., id=0., other=0.;
    for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){
      vec3 g=vec3(float(x),float(y),float(z)), o=rustHash(cell+g+40.), d=g+o-f; float r=dot(d,d);
      if(r<near){ next=near; other=id; near=r; id=o.x; } else if(r<next){ next=r; other=o.x; }
    }
    return vec3(sqrt(next)-sqrt(near),id,other);
  }`;
/** `wear`: 'plate' (cracks, and pieces gone from it down to a bare bed), 'holes' (gone altogether: there is something under it), 'cloth' (only dirtied). */
export const rustSurface = (scale, wear = 'plate') => `
  float rustPit=0.;
  if(uRust>.004){
    vec3 shard=rustShards(vSteelPos*${scale.toFixed(1)});
    float grain=rustHash(floor(vSteelPos*160.)).x, share=smoothstep(.12,1.,uRust);
    ${wear === 'cloth' ? `diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.09,.04)*(.6+.8*grain),.4*share*(1.-smoothstep(.0,.42,shard.x)));` : `
    // (metal and leather break; the scarf and the trousers under it all, drawn with the same stuff, are cloth and do not)
    vec3 made=diffuseColor.rgb; float hard=smoothstep(.012,.035,max(made.r,made.g))*(1.-smoothstep(3.2,4.6,made.r/max(made.g,.004)));
    float gone=step(shard.y,share*.4)*step(.5,hard), beside=step(shard.z,share*.4)*(1.-gone)*hard;
    ${wear === 'holes' ? 'if(gone>.5) discard;' : ''}
    float where=rustHash(floor(vSteelPos*${(scale * 0.55).toFixed(1)}+shard.y*.6)+90.).y, open=max(beside,smoothstep(where-.1,where+.1,uRust*.8)*hard);
    float crack=(1.-smoothstep(.008,.03+.035*uRust,shard.x))*open;
    // (rust: out of every break, thickest at its lip)
    float stain=(1.-smoothstep(.0,.16+.2*uRust,shard.x))*open*(.3+.45*uRust)+.45*beside*(1.-smoothstep(.05,.3,shard.x));
    rustPit=max(crack,max(gone*.85,stain*.6));
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.17,.065,.03),vec3(.36,.15,.055),grain),clamp(stain,0.,.8));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.035,.03)*(.6+.9*grain),gone*.94);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.016,.01,.008),crack);
    // (the torn edge of what is left: bright metal, where it broke)
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.5,.42),.7*beside*(1.-smoothstep(.0,.035,shard.x)));`}
  }`;
export const RUST_ROUGH = 'roughnessFactor = mix(roughnessFactor, .95, rustPit); ';

// Going to dust (deathByRust): rusted through from the feet up where he stands, and then blown away down the wind, from
// the top and the windward side. `uDust`: 0 whole; to 1 rusted solid; to 2 gone. Every material of his has it.
export const DUST_GLSL = 'uniform float uDust;\nuniform float uDustLight;\nuniform float uDustFrom;\nuniform float uDustTall;\nvarying vec3 vDustPos;\n';
export const DUST_SURFACE = `
  if(uDust>.001){
    // (uDustLight: he goes up in light instead (ascent.mjs): it fills him from the breast out, and he goes from the feet)
    float up=clamp((vDustPos.y-uDustFrom)/uDustTall,0.,1.), bit=fract(sin(dot(floor(vDustPos*85.),vec3(12.9,78.2,37.7)))*43758.5), lump=fract(sin(dot(floor(vDustPos*19.),vec3(39.3,11.1,83.1)))*24634.6);
    float from=mix(up*.75,abs(up-.68)*1.05,uDustLight), turned=smoothstep(from,from+.25,uDust+.12*(lump-.5));
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(mix(vec3(.05,.016,.007),vec3(.21,.072,.022),bit*.45+lump*.55),vec3(1.55,1.02,.4)*(.42+1.9*sqrt(dot(diffuseColor.rgb,vec3(.3,.6,.1))))*(.94+.12*bit),uDustLight),turned*.95);
    float left=uDust-1.;
    if(left>0.&&left*1.25>mix(1.-up,up,uDustLight)*.55+.3*lump+.22*bit) discard;
  }`;
export const dustUniforms = () => ({ uDust: { value: 0 }, uDustFrom: { value: 0 }, uDustTall: { value: 1.95 }, uDustLight: { value: 0 } });
/** Give `material` (a knight's own copy) the going to dust. uniforms: { uDust, uDustFrom, uDustTall, uDustLight }. */
export function dustable(material, uniforms) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey?.();
  material.onBeforeCompile = function (shader, renderer) {
    before?.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDustPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvDustPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${DUST_GLSL}`)
      .replace(shader.fragmentShader.includes('#include <alphatest_fragment>') ? '#include <alphatest_fragment>' : '#include <opaque_fragment>', (chunk) => `${DUST_SURFACE}\n${chunk}`);
  };
  material.customProgramCacheKey = () => `${key ?? ''}|dust-3`;
  material.needsUpdate = true;
  return material;
}

// What comes off him whole, and how far gone he is as it does. Only what has him still dressed underneath
export const PIECES = Object.freeze([{ part: 'Crest', at: 0.4 }, { part: 'PauldronL', at: 0.64 }, { part: 'PauldronR', at: 0.94 }].map(Object.freeze));
const FALL = Object.freeze({ gravity: 13, lies: 7, sinks: 1.2, bounce: 0.28 });
const _v = new THREE.Vector3(), _box = new THREE.Box3();

/** A piece of a knight as it is now, let go of him: a still copy of it, out in the world, falling. */
function letFall(mesh, scene, floorY, away) {
  const from = mesh.geometry, count = from.attributes.position.count, at = new Float32Array(count * 3);
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < count; i += 1) mesh.getVertexPosition(i, _v).applyMatrix4(mesh.matrixWorld).toArray(at, i * 3);
  const geometry = from.clone();
  geometry.deleteAttribute('skinIndex'); geometry.deleteAttribute('skinWeight');
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  _box.setFromBufferAttribute(geometry.attributes.position);
  const middle = _box.getCenter(new THREE.Vector3()), size = _box.getSize(new THREE.Vector3());
  geometry.translate(-middle.x, -middle.y, -middle.z); geometry.computeVertexNormals();
  const piece = new THREE.Mesh(geometry, [mesh.material].flat()[0]);
  piece.name = `Fallen${mesh.name}`; piece.position.copy(middle); piece.castShadow = piece.receiveShadow = true;
  scene.add(piece);
  return { piece, floorY, rest: Math.min(size.x, size.y, size.z) * 0.42, age: 0, down: false,
    pace: new THREE.Vector3(away.x * 1.5, 1.9, away.z * 1.5), spin: new THREE.Vector3(3 + Math.random() * 3, Math.random() * 2 - 1, Math.random() < 0.5 ? -4 : 4) };
}

const SWORD_KEY = 'spellblade-rust-sword-2';
/** The same on a knight's sword: `set(rust)` each frame. The shared steel is put aside for a copy only once it rusts. */
export function createRustedSword(root, dust = null) {
  const meshes = [], uniforms = { uRust: { value: 0 } }, copies = new Map(), made = new Set();
  root?.traverse?.((o) => { if (o.isMesh && /^HeroSword/i.test(o.name)) meshes.push(o); });
  const copyOf = (material) => {
    if (!material?.isMeshStandardMaterial || made.has(material) || material.userData?.preserveEmissive) return material;
    if (!copies.has(material)) {
      const copy = material.clone();
      copy.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSteelPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSteelPos = position;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSteelPos;\nuniform float uRust;${RUST_GLSL}`)
          .replace('#include <color_fragment>', `#include <color_fragment>${rustSurface(17)}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${RUST_ROUGH}`);
      };
      copy.customProgramCacheKey = () => SWORD_KEY;
      if (dust) dustable(copy, dust);
      copies.set(material, copy); made.add(copy);
    }
    return copies.get(material);
  };
  let worn = false, held = false;
  const wear = () => { for (const m of meshes) m.material = Array.isArray(m.material) ? m.material.map(copyOf) : copyOf(m.material); };
  // (only where it is still ours: a blade alight or under Sunder's heat has a metal of its own meanwhile)
  const shed = () => { const back = new Map([...copies].map(([was, copy]) => [copy, was])); for (const m of meshes) m.material = Array.isArray(m.material) ? m.material.map((x) => back.get(x) ?? x) : back.get(m.material) ?? m.material; };
  return {
    set(rust = 0) {
      uniforms.uRust.value = rust;
      if (rust > 0.004 || held) { wear(); worn = true; } else if (worn) { shed(); worn = false; }
    },
    /** Kept in its own copy, rust or none (it is going to dust with him). */
    hold(on) { held = on; },
    dispose() { shed(); for (const copy of made) copy.dispose(); copies.clear(); made.clear(); },
  };
}

/** Everything a knight's integrity shows on, eased: { set(rust, dt) }, over their plate (createSteelSheen) and sword. `falls`: whether pieces come off him whole; floorAt(x, z, y): the ground under one. */
export class KnightIntegrity {
  constructor(root, sheen, { falls = false, floorAt = null } = {}) {
    this.root = root; this.sheen = sheen; this.sword = createRustedSword(root, sheen?.dust); this.shown = 0; this.floorAt = floorAt;
    this.pieces = falls ? PIECES.map(({ part, at }) => ({ at, mesh: root?.getObjectByName?.(part) ?? null, off: false })).filter((p) => p.mesh?.isMesh) : [];
    this.fallen = [];
  }
  set(rust, dt = 0.016) {
    // (it opens quickly under the blow, and is simply gone with a new life)
    this.shown = rust < this.shown ? rust : THREE.MathUtils.lerp(this.shown, rust, 1 - Math.exp(-dt * 7));
    this.sheen?.rust?.(this.shown); this.sword.set(this.shown);
    for (const piece of this.pieces) {
      const off = this.shown >= piece.at;
      if (off === piece.off) { if (off) piece.mesh.visible = false; continue; }
      piece.off = off;
      if (off && piece.mesh.visible && this.root.visible) this.#off(piece.mesh);
      piece.mesh.visible = !off;
    }
    this.#fall(dt);
  }
  #off(mesh) {
    let scene = this.root; while (scene.parent) scene = scene.parent;
    const at = this.root.getWorldPosition(new THREE.Vector3()), side = /L$/.test(mesh.name) ? -1 : /R$/.test(mesh.name) ? 1 : 0;
    const away = new THREE.Vector3(side || 0.3, 0, side ? 0.2 : 1).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()));
    this.fallen.push(letFall(mesh, scene, this.floorAt?.(at.x, at.z, at.y) ?? at.y, away));
  }
  // (down, a bounce or two, and it lies there a while before it sinks away)
  #fall(dt) {
    for (const f of this.fallen) {
      f.age += dt;
      const { position, rotation } = f.piece;
      if (!f.down) {
        f.pace.y -= FALL.gravity * dt; position.addScaledVector(f.pace, dt);
        rotation.x += f.spin.x * dt; rotation.y += f.spin.y * dt; rotation.z += f.spin.z * dt;
        if (position.y < f.floorY + f.rest && f.pace.y < 0) {
          position.y = f.floorY + f.rest; f.pace.y *= -FALL.bounce; f.pace.x *= 0.5; f.pace.z *= 0.5; f.spin.multiplyScalar(0.4);
          if (f.pace.y < 0.5) f.down = true;
        }
      } else if (f.age > FALL.lies) position.y -= dt * 0.35;
    }
    const over = this.fallen.filter((f) => f.age > FALL.lies + FALL.sinks);
    if (over.length) { for (const f of over) { f.piece.removeFromParent(); f.piece.geometry.dispose(); } this.fallen = this.fallen.filter((f) => !over.includes(f)); }
  }
  /** What has fallen off him, taken up (he is out of sight, and it would hang where it was). */
  tidy() { for (const f of this.fallen) { f.piece.removeFromParent(); f.piece.geometry.dispose(); } this.fallen = []; }
  dispose() {
    for (const f of this.fallen) { f.piece.removeFromParent(); f.piece.geometry.dispose(); }
    for (const piece of this.pieces) if (piece.off) piece.mesh.visible = true;
    this.fallen = []; this.pieces = []; this.sword.dispose();
  }
}
