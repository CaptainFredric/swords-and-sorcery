import { clothChoice } from '../../shared/src/cosmetics.mjs';

// a champion's purple, deeper than any that can be bought (championView.mjs)
export const CHAMPION_CLOTH = Object.freeze([0.62, 0.12, 0.95]);

/** What of a knight's plate is cloth or crest, crimson and nothing browner, takes the champion's purple with his cape. (a material of his own) */
export function championed(material, uniforms) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey?.();
  material.onBeforeCompile = function (shader, renderer) {
    before?.call(this, shader, renderer); Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `varying vec3 vCrownAt;\n${shader.vertexShader}`.replace('#include <project_vertex>', '#include <project_vertex>\nvCrownAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    shader.fragmentShader = `uniform float ssChampion; uniform vec4 ssWipe; varying vec3 vCrownAt;\n${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
      { float crimson = smoothstep(3., 4.2, diffuseColor.r / max(diffuseColor.g, .0005)) * smoothstep(.35, .6, diffuseColor.b / max(diffuseColor.g, .0005)) * smoothstep(.02, .05, diffuseColor.r);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.r * vec3(${CHAMPION_CLOTH.join(', ')}), crimson * ssChampion * smoothstep(0., .05, dot(ssWipe.xyz, vCrownAt) + ssWipe.w)); }`);
  };
  material.customProgramCacheKey = () => `${key ?? ''}|champion-1`;
  return material;
}

// Isolated per knight. Recolour red cloth pixels only; the banner's gold embroidery and shading stay intact.
export function createClothDye(root) {
  const amount = { value: 0 };
  const tint = { value: [...clothChoice('crimson').tint] };
  // (a champion's: how much of it, and which side of a plane it has come to: championView.mjs)
  const champion = { value: 0 }, wipe = { value: { x: 0, y: 0, z: 0, w: 1 } };
  const owned = [];
  root.traverse((object) => {
    if (!object.isMesh || !/^Tabard(Front|Back)$/.test(object.name)) return;
    const clone = (source) => {
      const material = source.clone();
      material.onBeforeCompile = (shader) => {
        shader.uniforms.ssDyeAmount = amount;
        shader.uniforms.ssClothTint = tint;
        shader.uniforms.ssChampion = champion;
        shader.uniforms.ssWipe = wipe;
        shader.vertexShader = `varying vec3 vClothAt;\n${shader.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
          vClothAt = (modelMatrix * vec4(transformed, 1.)).xyz;`);
        shader.fragmentShader = `uniform float ssDyeAmount, ssChampion; uniform vec3 ssClothTint; uniform vec4 ssWipe; varying vec3 vClothAt;\n${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
          float clothMask = smoothstep(1.4, 1.9, diffuseColor.r / max(diffuseColor.g, 0.001))
            * smoothstep(1.1, 1.4, diffuseColor.r / max(diffuseColor.b, 0.001));
          float clothRed = diffuseColor.r, championSide = dot(ssWipe.xyz, vClothAt) + ssWipe.w, championHere = ssChampion * smoothstep(0., .05, championSide);
          diffuseColor.rgb = mix(diffuseColor.rgb, clothRed * ssClothTint, clothMask * ssDyeAmount);
          diffuseColor.rgb = mix(diffuseColor.rgb, clothRed * vec3(${CHAMPION_CLOTH.join(', ')}), clothMask * championHere);
          // (its gold thread catches the light he is in)
          diffuseColor.rgb *= 1. + championHere * (1. - clothMask) * .35;
        `);
      };
      material.customProgramCacheKey = () => 'spellblade-cloth-v3';
      owned.push(material);
      return material;
    };
    object.material = Array.isArray(object.material) ? object.material.map(clone) : clone(object.material);
  });
  return {
    set(id) {
      const item = clothChoice(id);
      amount.value = item.id === 'crimson' ? 0 : 1;
      tint.value = [...item.tint];
    },
    /** The champion's purple: how much of it (0..1), on the positive side of `plane` (x, y, z, w; a Vector4). */
    champion(level, plane = null) { champion.value = level; if (plane) wipe.value = plane; },
    /** (for whatever else of him is to turn with it: championed()) */
    uniforms: { ssChampion: champion, ssWipe: wipe },
    dispose() { owned.forEach((m) => m.dispose()); },
  };
}
