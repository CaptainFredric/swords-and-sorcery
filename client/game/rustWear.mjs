// A knight lacking integrity (Sunder All That Rusts: shared/src/rust.mjs), seen on them: cracks spread over the plate and
// the blade, rust creeps out of them, and flakes of the surface come away and leave bare pitted metal. Drawn in the
// knight's own materials, in the plate's own resting place, so it stays where it opened however they move. Nothing of
// the model is changed, and nothing is worked out for a knight who is whole.
import * as THREE from 'three';

/** For a material's shader: needs `vec3 vSteelPos` (the resting place) and `uniform float uRust` (0 whole .. 1). */
export const RUST_GLSL = `
  vec3 rustHash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
  // (x: how near the edge between two shards; y: which shard)
  vec2 rustShards(vec3 p){
    vec3 cell=floor(p), f=fract(p); float near=9., next=9., id=0.;
    for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){
      vec3 g=vec3(float(x),float(y),float(z)), o=rustHash(cell+g+40.), d=g+o-f; float r=dot(d,d);
      if(r<near){ next=near; near=r; id=o.x; } else if(r<next) next=r;
    }
    return vec2(sqrt(next)-sqrt(near),id);
  }`;
export const rustSurface = (scale) => `
  float rustPit=0.;
  if(uRust>.004){
    vec2 shard=rustShards(vSteelPos*${scale.toFixed(1)}), small=rustShards(vSteelPos*${(scale * 2.7).toFixed(1)}+7.);
    float where=rustHash(floor(vSteelPos*${(scale * 0.55).toFixed(1)}+shard.y*.6)+90.).y, open=smoothstep(where-.12,where+.1,uRust*1.15);
    float crack=(1.-smoothstep(.012,.05+.05*uRust,shard.x))*open;
    crack=max(crack,.75*(1.-smoothstep(.02,.08,small.x))*open*smoothstep(.45,.9,uRust));
    float stain=(1.-smoothstep(.0,.34,shard.x))*open*(.35+.5*uRust);
    // (a shard gone altogether: its bare bed, brighter along the broken edge)
    float gone=step(shard.y,(uRust-.22)*.42);
    float lip=gone*(1.-smoothstep(.02,.1,shard.x));
    rustPit=max(crack,gone*.8);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.115,.04)*(.7+.6*small.y),clamp(stain,0.,.85));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.05,.035)*(.7+.9*small.y),gone*.92);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.01,.007),crack);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.42,.33),lip*.55);
  }`;
export const RUST_ROUGH = 'roughnessFactor = mix(roughnessFactor, .95, rustPit); ';

const SWORD_KEY = 'spellblade-rust-sword-1';
/** The same on a knight's sword: `set(rust)` each frame. The shared steel is put aside for a copy only once it rusts. */
export function createRustedSword(root) {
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
      copies.set(material, copy); made.add(copy);
    }
    return copies.get(material);
  };
  let worn = false;
  const wear = () => { for (const m of meshes) m.material = Array.isArray(m.material) ? m.material.map(copyOf) : copyOf(m.material); };
  // (only where it is still ours: a blade alight or under Sunder's heat has a metal of its own meanwhile)
  const shed = () => { const back = new Map([...copies].map(([was, copy]) => [copy, was])); for (const m of meshes) m.material = Array.isArray(m.material) ? m.material.map((x) => back.get(x) ?? x) : back.get(m.material) ?? m.material; };
  return {
    set(rust = 0) {
      uniforms.uRust.value = rust;
      if (rust > 0.004) { wear(); worn = true; } else if (worn) { shed(); worn = false; }
    },
    dispose() { shed(); for (const copy of made) copy.dispose(); copies.clear(); made.clear(); },
  };
}

/** Everything a knight's integrity shows on, eased: { set(rust, dt) }, over their plate (createSteelSheen) and sword. */
export class KnightIntegrity {
  constructor(root, sheen) { this.sheen = sheen; this.sword = createRustedSword(root); this.shown = 0; }
  set(rust, dt = 0.016) {
    // (it opens quickly under the blow, and is simply gone with a new life)
    this.shown = rust < this.shown ? rust : THREE.MathUtils.lerp(this.shown, rust, 1 - Math.exp(-dt * 7));
    this.sheen?.rust?.(this.shown); this.sword.set(this.shown);
  }
  dispose() { this.sword.dispose(); }
}
